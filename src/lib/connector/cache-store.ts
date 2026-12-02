// The narrow write path for Claude-triggered combo checks (contract claude-connector-combos-and-edhrec-scores.md section 3).
// It exposes exactly one function, which calls only the database function save_deck_combo_check. No table access, no generic query.
// The caller passes the verified user id from the connector token; the database function refuses a deck that is not that user's.
export { saveDeckComboCheck } from '../combos/save-check'
