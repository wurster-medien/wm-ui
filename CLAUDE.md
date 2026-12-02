# wm-ui

Gemeinsames Design der Filament-Plattformen: Kundenbereich (mein.wurster-medien) und Social Hub. Die Projekte binden das Paket per Composer mit fester Version ein. Eine Änderung kommt erst an, wenn sie einen Tag `vX.Y.Z` hat und das Projekt auf diese Version hebt.

## CSS

- **Quellen in `resources/css`**, eine Datei je Thema, ihre Reihenfolge steht in `SOURCES` in `bin/css.php`. `resources/dist/wm-ui.css` wird daraus gebaut: `php bin/css.php` (oder `composer css`), nie von Hand ändern, gebaute Datei mit committen. `php bin/css.php --check` prüft alles Folgende, auch in der CI bei jedem Push.
- **Beim Thema einordnen, nicht ans Ende hängen.** Gibt es den Selektor schon, dort ergänzen; die Prüfung meldet doppelte Selektoren, auch über Dateien hinweg. Ein neues Thema bekommt eine eigene Datei und einen Eintrag in `SOURCES`.
- **Eine Klasse, eine Bedeutung.** Klassen beginnen mit `wm-`, Zustände heißen `is-*`. Vor einem neuen Namen in `resources/css` und in den Views der Projekte suchen: `.wm-note` war für die Erklärung unter Auswertungen und für die Teamnotiz vergeben, die Notiz hat die Erklärungen verstellt.
- **Eine Deklaration je Zeile**, `{` am Zeilenende, vier Leerzeichen, Kommentare bis etwa 130 Zeichen. Zum Aufräumen geht `npx prettier --parser css --print-width 120 --tab-width 4 --write resources/css/<datei>.css`.
- **Breakpoints in rem und in Bereichsschreibweise:** `(width >= 40rem)` ab, `(width < 40rem)` darunter, keine Krücken wie `79.99rem`. Stufen wie in Filament: 40, 48, 64, 80, 96rem. Ein anderer Wert nur mit Grund in `ALLOWED_EXTRA` in `bin/css.php`.
- **Durchgezählte Klassen** (Lage im Raster von Kalender und Ressourcen) erzeugt `generated()` in `bin/css.php`. In der Quelle steht an ihrer Stelle `/* erzeugt: <name> */`. Mehr Stufen dort einstellen, nicht ausschreiben.
- **Kommentare sagen, was etwas ist und warum.** Wer es wann wollte, Versionen und Ticketkürzel gehören in die Commit-Nachricht, nicht ins CSS.
- In den Views der Projekte keine `style`-Attribute oder -Elemente (`DesignRules`), dafür eine Klasse hier.
