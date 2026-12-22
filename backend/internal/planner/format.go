package planner

import (
	"fmt"
	"math"
	"strconv"
	"strings"

	"racion/internal/i18n"
)

// Money — сумма в валюте страны: «1 234 ₽», «12,50 Br», «1 500 ₸», «12,50 €», «$12.50», «£3.20», «45 kr».
func (c Country) Money(v float64) string {
	// В сохранённой неделе остаются код и валюта, но не правила форматирования.
	if c.ThouSep == "" {
		if format, ok := countryBy[c.Code]; ok {
			c.ThouSep, c.DecSep, c.SymbolBefore = format.ThouSep, format.DecSep, format.SymbolBefore
		}
	}
	v = c.RoundMoney(v)
	neg := v < 0
	if neg {
		v = -v
	}
	whole := int64(math.Floor(v + 1e-9))
	frac := int64(math.Round((v - float64(whole)) * math.Pow(10, float64(c.Decimals))))
	if c.Decimals > 0 && frac >= int64(math.Pow(10, float64(c.Decimals))) {
		whole++
		frac = 0
	}
	s := strconv.FormatInt(whole, 10)
	thou, dec := c.ThouSep, c.DecSep
	if thou == "" {
		thou = " "
	}
	if dec == "" {
		dec = ","
	}
	var b strings.Builder
	for i, ch := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			b.WriteString(thou)
		}
		b.WriteRune(ch)
	}
	num := b.String()
	if c.Decimals > 0 {
		num += dec + fmt.Sprintf("%0*d", c.Decimals, frac)
	}
	if neg {
		num = "−" + num
	}
	if c.SymbolBefore {
		return c.Symbol + num
	}
	return num + " " + c.Symbol
}

// FormatQty — количество с единицей на языке: «400 г», «1,5 кг», «2 шт».
func FormatQty(l i18n.Lang, v float64, unit string) string {
	dec := i18n.Meta(l).Decimal
	if dec == "" {
		dec = ","
	}
	switch unit {
	case "pcs":
		if v == math.Trunc(v) {
			return fmt.Sprintf("%d %s", int(v), i18n.T(l, "unit.pcs"))
		}
		return strings.Replace(fmt.Sprintf("%.1f %s", v, i18n.T(l, "unit.pcs")), ".", dec, 1)
	case "ml":
		if v >= 1000 {
			return strings.Replace(fmt.Sprintf("%.2g %s", v/1000, i18n.T(l, "unit.l")), ".", dec, 1)
		}
		if v > 0 && v < 1 {
			return strings.Replace(fmt.Sprintf("%.1f %s", v, i18n.T(l, "unit.ml")), ".", dec, 1)
		}
		return fmt.Sprintf("%d %s", int(math.Round(v)), i18n.T(l, "unit.ml"))
	default:
		if v >= 1000 {
			return strings.Replace(fmt.Sprintf("%.2g %s", v/1000, i18n.T(l, "unit.kg")), ".", dec, 1)
		}
		if v > 0 && v < 1 {
			return strings.Replace(fmt.Sprintf("%.1f %s", v, i18n.T(l, "unit.g")), ".", dec, 1)
		}
		return fmt.Sprintf("%d %s", int(math.Round(v)), i18n.T(l, "unit.g"))
	}
}

// В списке нужен точный вес. FormatQty для карточек округляет 1050 г до 1 кг.
func shopQty(lang i18n.Lang, value float64, unit string) string {
	if unit != "g" && unit != "ml" {
		return FormatQty(lang, value, unit)
	}
	// Длинные дроби удобнее читать в исходной единице, например 1002,5 г.
	if value >= 1000 && math.Mod(value, 10) == 0 {
		value /= 1000
		if unit == "g" {
			unit = "kg"
		} else {
			unit = "l"
		}
	}
	n := strconv.FormatFloat(value, 'f', -1, 64)
	if dec := i18n.Meta(lang).Decimal; dec != "" {
		n = strings.Replace(n, ".", dec, 1)
	}
	return n + " " + i18n.T(lang, "unit."+unit)
}

// ShoppingQuantity даёт одну подпись для списка в ботах, меню и кухонном помощнике.
func (it ShopItem) ShoppingQuantity(lang i18n.Lang) string {
	qty := func(n float64) string { return shopQty(lang, n, it.Unit) }
	pack := func(count int, size float64) string {
		if count == 1 {
			return qty(size)
		}
		return fmt.Sprintf("%d × %s", count, qty(size))
	}
	if it.AtHome {
		return i18n.T(lang, "item.home", qty(it.Needed))
	}
	amount := qty(it.Buy)
	switch {
	case len(it.Parts) > 0:
		parts := make([]string, len(it.Parts))
		for i, part := range it.Parts {
			parts[i] = pack(part.Count, part.Size)
		}
		amount = strings.Join(parts, " + ")
	case it.Pieces > 0:
		pieces := FormatQty(lang, float64(it.Pieces), "pcs")
		if it.Buy < it.PieceWeight {
			// В старой неделе могла сохраниться цена за часть одного плода.
			amount = i18n.T(lang, "item.estimate") + " " + amount + " · " + pieces + " ≈ " + qty(it.PieceWeight)
		} else {
			amount += " (≈ " + pieces + ")"
		}
	case !it.Loose && it.Unit != "pcs" && it.Packs > 1:
		amount = pack(it.Packs, it.Pack)
	}
	if it.Needed > 0 && (it.Needed != it.Buy || it.Home > 0) {
		amount += " · " + i18n.T(lang, "item.need", qty(it.Needed))
	}
	if it.Home > 0 {
		amount += " · " + i18n.T(lang, "item.home", qty(it.Home))
	}
	return amount
}
