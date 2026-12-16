package ai

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
)

type cloudTestTransport func(*http.Request) (*http.Response, error)

func (f cloudTestTransport) RoundTrip(req *http.Request) (*http.Response, error) { return f(req) }
func cloudResponse(status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}
}
func TestCloudChecksBothPricesBeforeSending(t *testing.T) {
	for _, meta := range []string{`{}`, `{"prompt_tokens_cost":0}`, `{"prompt_tokens_cost":1,"generated_tokens_cost":0}`, `{"prompt_tokens_cost":0,"generated_tokens_cost":1}`} {
		c := NewCloud("test")
		c.client.Transport = cloudTestTransport(func(req *http.Request) (*http.Response, error) {
			if req.Method != "GET" || req.Header.Get("Authorization") != "" {
				t.Fatal("unexpected authenticated request")
			}
			return cloudResponse(200, `{"data":[{"id":"`+CloudModel+`","metadata":`+meta+`}]}`), nil
		})
		if _, err := c.Ask(context.Background(), "", "", nil, nil); !errors.Is(err, ErrCloudPrice) {
			t.Fatal(err)
		}
	}
}
func TestCloudContinuation(t *testing.T) {
	c := NewCloud("test")
	calls := 0
	c.client.Transport = cloudTestTransport(func(req *http.Request) (*http.Response, error) {
		if req.URL.Host != "foundation-models.api.cloud.ru" {
			t.Fatal(req.URL.Host)
		}
		if req.Method == "GET" {
			return cloudResponse(200, `{"data":[{"id":"`+CloudModel+`","metadata":{"prompt_tokens_cost":0,"generated_tokens_cost":0}}]}`), nil
		}
		if req.Header.Get("Authorization") != "Bearer test" {
			t.Fatal("missing authorization")
		}
		var input struct {
			Model    string
			Messages []cloudTurn
		}
		if err := json.NewDecoder(req.Body).Decode(&input); err != nil || input.Model != CloudModel {
			t.Fatal("wrong model")
		}
		calls++
		if calls == 1 {
			return cloudResponse(200, `{"choices":[{"message":{"role":"assistant","tool_state_id":"turn1","tool_calls":[{"id":"A","type":"function","function":{"name":"product","arguments":"{}"}}]}}]}`), nil
		}
		if len(input.Messages) != 4 || input.Messages[2].State != "turn1" || input.Messages[3].ID != "A" || input.Messages[3].Content != `["oats"]` {
			t.Fatal("lost tool context")
		}
		return cloudResponse(200, `{"choices":[{"message":{"role":"assistant","content":"done"}}]}`), nil
	})
	answer, err := c.Ask(context.Background(), "system", "question", nil, func(name string, a json.RawMessage) any {
		if name != "product" {
			t.Fatal(name)
		}
		return []string{"oats"}
	})
	if err != nil || answer != "done" || calls != 2 {
		t.Fatalf("%d: %s %v", calls, answer, err)
	}
}
func TestCloudBusy(t *testing.T) {
	c := NewCloud("test")
	c.client.Transport = cloudTestTransport(func(*http.Request) (*http.Response, error) { return cloudResponse(429, "busy"), nil })
	if _, err := c.Ask(context.Background(), "", "", nil, nil); !errors.Is(err, ErrCloudQuota) {
		t.Fatal(err)
	}
	if _, err := NewCloud("").Ask(context.Background(), "", "", nil, nil); !errors.Is(err, ErrDisabled) {
		t.Fatal(err)
	}
}
