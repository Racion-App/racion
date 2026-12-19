package seed

import "encoding/json"

// ChefRecipe keeps the quantities for one complete recipe. The videos don't
// consistently state yields, so these rows must not become planner portions.
type ChefRecipe struct {
	Slug        string   `json:"slug"`
	Title       string   `json:"title"`
	Category    string   `json:"category"`
	Ingredients []string `json:"ingredients"`
	Steps       []string `json:"steps"`
	Source      string   `json:"source"`
	Pictures    []string `json:"pictures"`
}

func MaratRecipes() ([]ChefRecipe, error) {
	raw, err := data.ReadFile("data/chef_marat.json")
	if err != nil {
		return nil, err
	}
	var rows []ChefRecipe
	err = json.Unmarshal(raw, &rows)
	return rows, err
}
