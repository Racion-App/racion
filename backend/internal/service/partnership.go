package service

import (
	"archive/zip"
	"bytes"
	"context"
	"path"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"racion/internal/domain"
)

const MaxPartnershipDocuments = 3
const MaxPartnershipDocumentBytes = 10 << 20

type PartnershipRepo interface {
	Create(context.Context, domain.PartnershipRequest) error
	List(context.Context, int, int) ([]domain.PartnershipRequest, error)
	Document(context.Context, string, int) (domain.PartnershipDocument, error)
}

type PartnershipRequests struct{ repo PartnershipRepo }

type PartnershipValidationError string

func (e PartnershipValidationError) Error() string { return string(e) }

var partnershipID = regexp.MustCompile(`^[A-Z2-7]{26}$`)

func (p *PartnershipRequests) Submit(ctx context.Context, req domain.PartnershipRequest) error {
	if !partnershipID.MatchString(req.ID) {
		return PartnershipValidationError("Обновите страницу и отправьте предложение ещё раз.")
	}
	for _, field := range []struct {
		value string
		max   int
		msg   string
	}{
		{req.Company, 160, "Укажите название компании (до 160 символов)."},
		{req.Name, 120, "Укажите ваше имя (до 120 символов)."},
		{req.Contact, 240, "Укажите контакт в выбранном мессенджере (до 240 символов)."},
		{req.Proposal, 4000, "Опишите предложение (до 4 000 символов)."},
	} {
		if field.value == "" || !utf8.ValidString(field.value) || strings.ContainsRune(field.value, 0) || utf8.RuneCountInString(field.value) > field.max {
			return PartnershipValidationError(field.msg)
		}
	}
	switch req.Messenger {
	case "telegram", "whatsapp", "max":
	default:
		return PartnershipValidationError("Выберите мессенджер для ответа.")
	}
	if len(req.Documents) > MaxPartnershipDocuments {
		return PartnershipValidationError("Можно приложить до трёх документов.")
	}
	total := 0
	for i := range req.Documents {
		doc := &req.Documents[i]
		total += len(doc.Content)
		if total > MaxPartnershipDocumentBytes {
			return PartnershipValidationError("Общий размер документов должен быть не больше 10 МБ.")
		}
		doc.Name = strings.TrimSpace(path.Base(strings.ReplaceAll(doc.Name, `\`, "/")))
		if !utf8.ValidString(doc.Name) || utf8.RuneCountInString(doc.Name) > 160 || strings.ContainsFunc(doc.Name, unicode.IsControl) || !partnershipDocumentValid(*doc) {
			return PartnershipValidationError("Приложите документы в формате PDF, DOCX, XLSX или PPTX.")
		}
	}
	return p.repo.Create(ctx, req)
}

func partnershipDocumentValid(doc domain.PartnershipDocument) bool {
	var main string
	switch strings.ToLower(path.Ext(doc.Name)) {
	case ".pdf":
		return bytes.HasPrefix(doc.Content, []byte("%PDF-"))
	case ".docx":
		main = "word/document.xml"
	case ".xlsx":
		main = "xl/workbook.xml"
	case ".pptx":
		main = "ppt/presentation.xml"
	default:
		return false
	}
	archive, err := zip.NewReader(bytes.NewReader(doc.Content), int64(len(doc.Content)))
	if err != nil {
		return false
	}
	// Проверяем структуру контейнера по каталогу ZIP, без распаковки.
	var hasTypes, hasMain bool
	for _, file := range archive.File {
		hasTypes = hasTypes || file.Name == "[Content_Types].xml"
		hasMain = hasMain || file.Name == main
	}
	return hasTypes && hasMain
}

func (p *PartnershipRequests) List(ctx context.Context, limit, offset int) ([]domain.PartnershipRequest, error) {
	return p.repo.List(ctx, limit, offset)
}

func (p *PartnershipRequests) Document(ctx context.Context, id string, number int) (domain.PartnershipDocument, error) {
	if !partnershipID.MatchString(id) || number < 1 || number > MaxPartnershipDocuments {
		return domain.PartnershipDocument{}, domain.ErrNotFound
	}
	return p.repo.Document(ctx, id, number)
}
