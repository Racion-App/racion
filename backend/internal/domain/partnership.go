package domain

import "time"

type PartnershipRequest struct {
	ID        string                `json:"id"`
	Company   string                `json:"company"`
	Name      string                `json:"name"`
	Messenger string                `json:"messenger"`
	Contact   string                `json:"contact"`
	Proposal  string                `json:"proposal"`
	CreatedAt time.Time             `json:"createdAt"`
	Documents []PartnershipDocument `json:"documents"`
}

type PartnershipDocument struct {
	Number  int    `json:"number"`
	Name    string `json:"name"`
	Content []byte `json:"-"`
}
