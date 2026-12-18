package domain

import (
	"time"

	"racion/internal/planner"
)

type Potluck struct {
	ID      string `json:"-"`
	Version int64  `json:"-"`
	Host    string
	Menu    planner.PotluckMenu
	Claims  map[int]PotluckClaim
}

type PotluckClaim struct {
	Actor string
	Name  string
}

// PotluckSummary описывает один стол для текущего участника без имён гостей и ключей доступа.
type PotluckSummary struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	Guests    int       `json:"guests"`
	Host      bool      `json:"host"`
	Taken     int       `json:"taken"`
	Total     int       `json:"total"`
	Mine      int       `json:"mine"`
	CreatedAt time.Time `json:"createdAt"`
	Image     string    `json:"image,omitempty"`
}
