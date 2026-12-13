package http

import (
	"bytes"
	"crypto/rand"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"strings"

	"go.uber.org/zap"

	"racion/internal/domain"
	"racion/internal/geo"
	"racion/internal/service"
)

const partnershipPath = "/partnership"
const partnershipSizeError = "Общий размер документов должен быть не больше 10 МБ."

var partnershipOrigin = http.NewCrossOriginProtection()

func (s *Server) partnershipPage(w http.ResponseWriter, r *http.Request) {
	s.renderPartnership(w, r, http.StatusOK, domain.PartnershipRequest{ID: rand.Text(), Messenger: "telegram"}, "")
}

func (s *Server) renderPartnership(w http.ResponseWriter, r *http.Request, status int, form domain.PartnershipRequest, message string) {
	pl, _ := s.localeFromPath(r)
	base := s.baseURL(r)
	sent := r.Method == http.MethodGet && r.URL.Query().Get("sent") == "1"
	var buf bytes.Buffer
	err := pageTpl.ExecuteTemplate(&buf, "partnership.html", map[string]any{
		"Base": pageBase{Title: "Сотрудничество с Рационом", Description: "Предложите Рациону сотрудничество. Обсуждаем интеграции с магазинами и доставкой, совместные подборки и проекты для тех, кто готовит дома.",
			Canonical: base + partnershipPath, OGImage: brandOG(base, pl.L), OGWide: true, User: currentUser(r) != nil,
			NoIndex: sent || status != http.StatusOK, NoTracking: true},
		"L": pl.L, "P": pl.P, "Country": pl.Country, "Form": form, "Error": message, "Sent": sent,
	})
	if err != nil {
		s.log.Error("partnership page", zap.Error(err))
		http.Error(w, "template error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(status)
	_, _ = buf.WriteTo(w)
}

func (s *Server) submitPartnership(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	wantsJSON := r.Header.Get("Accept") == "application/json"
	var form domain.PartnershipRequest
	fail := func(status int, msg string) {
		if wantsJSON {
			writeErr(w, status, msg)
			return
		}
		if form.ID == "" {
			form.ID, form.Messenger = rand.Text(), "telegram"
		}
		s.renderPartnership(w, r, status, form, msg)
	}
	succeed := func() {
		if wantsJSON {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		http.Redirect(w, r, partnershipPath+"?sent=1#proposal", http.StatusSeeOther)
	}
	if err := partnershipOrigin.Check(r); err != nil {
		fail(http.StatusForbidden, "Откройте форму на сайте «Рациона» и отправьте предложение оттуда.")
		return
	}
	if !s.lim.partnership.allow(quotaKey(geo.ClientIP(r))) {
		w.Header().Set("Retry-After", "60")
		fail(http.StatusTooManyRequests, "Слишком много попыток. Попробуйте через минуту.")
		return
	}
	select {
	case s.partnershipSlots <- struct{}{}:
		defer func() { <-s.partnershipSlots }()
	default:
		fail(http.StatusServiceUnavailable, "Форма сейчас занята. Попробуйте отправить предложение чуть позже.")
		return
	}
	const maxBody = service.MaxPartnershipDocumentBytes + (64 << 10)
	r.Body = http.MaxBytesReader(w, r.Body, maxBody)
	if err := r.ParseMultipartForm(maxBody); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			fail(http.StatusRequestEntityTooLarge, partnershipSizeError)
		} else {
			fail(http.StatusBadRequest, "Проверьте поля и документы, затем попробуйте ещё раз.")
		}
		return
	}
	defer r.MultipartForm.RemoveAll()
	if r.PostFormValue("website") != "" {
		succeed()
		return
	}
	form = domain.PartnershipRequest{
		ID: r.PostFormValue("request_id"), Company: strings.TrimSpace(r.PostFormValue("company")),
		Name: strings.TrimSpace(r.PostFormValue("name")), Messenger: r.PostFormValue("messenger"),
		Contact: strings.TrimSpace(r.PostFormValue("contact")), Proposal: strings.TrimSpace(r.PostFormValue("proposal")),
	}
	files := r.MultipartForm.File["documents"]
	if len(files) > service.MaxPartnershipDocuments {
		fail(http.StatusBadRequest, "Можно приложить до трёх документов.")
		return
	}
	for _, file := range files {
		source, err := file.Open()
		if err != nil {
			fail(http.StatusBadRequest, "Не удалось прочитать документ. Приложите его снова.")
			return
		}
		content, err := io.ReadAll(source)
		_ = source.Close()
		if err != nil {
			fail(http.StatusBadRequest, "Не удалось прочитать документ. Приложите его снова.")
			return
		}
		form.Documents = append(form.Documents, domain.PartnershipDocument{Name: file.Filename, Content: content})
	}
	if err := s.svc.Partnerships.Submit(r.Context(), form); err != nil {
		var invalid service.PartnershipValidationError
		if errors.As(err, &invalid) {
			fail(http.StatusBadRequest, invalid.Error())
			return
		}
		s.log.Error("partnership submit", zap.Error(err))
		fail(http.StatusInternalServerError, "Не удалось сохранить предложение. Попробуйте ещё раз чуть позже.")
		return
	}
	succeed()
}

func (s *Server) adminPartnerships(w http.ResponseWriter, r *http.Request) {
	if s.requirePerm(w, r, service.PermPartners) == nil {
		return
	}
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	page = max(1, min(100000, page))
	const pageSize = 20
	items, err := s.svc.Partnerships.List(r.Context(), pageSize+1, (page-1)*pageSize)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items[:min(len(items), pageSize)], "hasNext": len(items) > pageSize})
}

func (s *Server) adminPartnershipDocument(w http.ResponseWriter, r *http.Request) {
	if s.requirePerm(w, r, service.PermPartners) == nil {
		return
	}
	number, _ := strconv.Atoi(r.PathValue("number"))
	doc, err := s.svc.Partnerships.Document(r.Context(), r.PathValue("id"), number)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": doc.Name}))
	w.Header().Set("Content-Length", strconv.Itoa(len(doc.Content)))
	w.Header().Set("X-Content-Type-Options", "nosniff")
	_, _ = w.Write(doc.Content)
}
