package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"
)

// Отдельный клиент для публичного помощника. Никакого перехода на платные модели.
const CloudModel = "GigaChat/GigaChat-4-708B-A41"
const cloudAPI = "https://foundation-models.api.cloud.ru/v1"

var (
	ErrCloudPrice = errors.New("free model is not confirmed")
	ErrCloudBusy  = errors.New("cloud model unavailable")
	ErrCloudQuota = errors.New("cloud model at capacity")
)

type Cloud struct {
	key    string
	client *http.Client
	slots  chan struct{}
}

func NewCloud(key string) *Cloud {
	if strings.TrimSpace(key) == "" {
		return nil
	}
	return &Cloud{key: strings.TrimSpace(key), client: &http.Client{Timeout: 24 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}, slots: make(chan struct{}, 4)}
}

type cloudAction struct {
	ID       string `json:"id"`
	Type     string `json:"type"`
	Function struct {
		Name string `json:"name"`
		Args string `json:"arguments"`
	} `json:"function"`
}
type cloudTurn struct {
	Role    string        `json:"role"`
	Content string        `json:"content"`
	State   string        `json:"tool_state_id,omitempty"`
	Calls   []cloudAction `json:"tool_calls,omitempty"`
	Name    string        `json:"name,omitempty"`
	ID      string        `json:"tool_call_id,omitempty"`
}

// Передаём ключ только на фиксированный endpoint. Тексты и ответы не пишем в лог.
func (c *Cloud) request(ctx context.Context, path string, body, out any) error {
	method := http.MethodGet
	var reader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return ErrCloudBusy
		}
		method = http.MethodPost
		reader = bytes.NewReader(data)
	}
	req, err := http.NewRequestWithContext(ctx, method, cloudAPI+path, reader)
	if err != nil {
		return ErrCloudBusy
	}
	if body != nil {
		req.Header.Set("Authorization", "Bearer "+c.key)
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := c.client.Do(req)
	if err != nil {
		return ErrCloudBusy
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusTooManyRequests {
		return ErrCloudQuota
	}
	if resp.StatusCode != http.StatusOK {
		return ErrCloudBusy
	}
	if json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(out) != nil {
		return ErrCloudBusy
	}
	return nil
}

// У Preview может измениться тариф. Отсутствие цены не считаем нулевой ценой.
func (c *Cloud) free(ctx context.Context) error {
	var models struct {
		Data []struct {
			ID       string `json:"id"`
			Metadata struct {
				In  *float64 `json:"prompt_tokens_cost"`
				Out *float64 `json:"generated_tokens_cost"`
			} `json:"metadata"`
		} `json:"data"`
	}
	check, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := c.request(check, "/models", nil, &models); err != nil {
		return err
	}
	for _, model := range models.Data {
		m := model.Metadata
		if model.ID == CloudModel && m.In != nil && m.Out != nil && *m.In == 0 && *m.Out == 0 {
			return nil
		}
	}
	return ErrCloudPrice
}

type ToolFunc func(name string, args json.RawMessage) any

func (c *Cloud) Ask(ctx context.Context, system, question string, tools []any, run ToolFunc) (string, error) {
	if c == nil {
		return "", ErrDisabled
	}
	select {
	case c.slots <- struct{}{}:
		defer func() { <-c.slots }()
	default:
		return "", ErrCloudQuota
	}
	if err := c.free(ctx); err != nil {
		return "", err
	}
	turns := []cloudTurn{{Role: "system", Content: system}, {Role: "user", Content: question}}
	for step := 0; step < 3; step++ {
		payload := map[string]any{"model": CloudModel, "max_tokens": 1500, "temperature": 0.25, "top_p": 0.95, "provider": map[string]string{"sort": "price"}, "messages": turns}
		if step < 2 {
			payload["tools"] = tools
		}
		var resp struct {
			Choices []struct {
				Message cloudTurn `json:"message"`
				Finish  string    `json:"finish_reason"`
			} `json:"choices"`
		}
		if err := c.request(ctx, "/chat/completions", payload, &resp); err != nil {
			return "", err
		}
		if len(resp.Choices) == 0 {
			return "", ErrCloudBusy
		}
		choice := resp.Choices[0]
		msg := choice.Message
		if msg.Role != "assistant" {
			return "", ErrCloudBusy
		}
		if len(msg.Calls) == 0 {
			if strings.TrimSpace(msg.Content) == "" || choice.Finish == "length" {
				return "", ErrCloudBusy
			}
			return strings.TrimSpace(msg.Content), nil
		}
		if step == 2 || len(msg.Calls) > 5 {
			return "", ErrCloudBusy
		}
		turns = append(turns, msg)
		for _, call := range msg.Calls {
			fn := call.Function
			if call.Type != "function" || call.ID == "" || len(fn.Args) > 8192 || !json.Valid([]byte(fn.Args)) {
				return "", ErrCloudBusy
			}
			result, err := json.Marshal(run(fn.Name, json.RawMessage(fn.Args)))
			if err != nil || len(result) > 180000 {
				return "", ErrCloudBusy
			}
			turns = append(turns, cloudTurn{Role: "tool", ID: call.ID, Name: fn.Name, Content: string(result)})
		}
	}
	return "", ErrCloudBusy
}
