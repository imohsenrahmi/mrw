# 08 — UI/UX Specification
## Information Architecture
Sign in → Dashboard → Workspace → Team → Board → task columns.

## Desktop
A sidebar provides workspace/team navigation. The header contains search, language, theme and notification affordances. Main content presents summary metrics and a Kanban board.

## Mobile
The desktop sidebar is replaced by a bottom navigation treatment. Board columns scroll horizontally. Forms use responsive modal dialogs.

## Localization
Persian is the default RTL language; English switches the document to LTR. Core labels are translated, but a full locale-catalog migration for every message and route remains required.

## Themes
CSS design tokens support light and dark surfaces. The selected theme is persisted locally.

## Accessibility
Use semantic elements, labeled controls, visible focus, keyboard support and accessible modal behavior. A full WCAG audit has not been performed.
