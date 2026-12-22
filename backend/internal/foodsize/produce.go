// Package foodsize хранит общие ориентиры для ввода рецептов и списка покупок.
package foodsize

// ProduceGrams — примерная масса одного целого овоща или фрукта.
// Ноль означает, что количество штук по весу оценивать не стоит.
func ProduceGrams(id string) float64 { return produce[id] }

var produce = map[string]float64{
	"onion": 100, "potato": 150, "carrot": 80, "tomato": 120, "cucumber": 120, "bell_pepper": 150, "apple": 180,
	"banana": 120, "lemon": 100, "orange": 200, "zucchini": 300, "eggplant": 250, "beet": 200, "pear": 170,
	"sweet_potato": 200,
}
