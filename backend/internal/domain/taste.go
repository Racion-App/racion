package domain

// TastePair хранит только хеши случайных ключей и id рецептов. nil — участник ещё
// не ответил, пустой список — пропустил все блюда.
type TastePair struct {
	ID, Host, Guest             string
	Deck, HostLikes, GuestLikes []string
}
