package domain

import "racion/internal/planner"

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
