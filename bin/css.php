<?php

/**
 * Baut resources/dist/wm-ui.css aus den Quellen in resources/css und prüft die Regeln dafür (CLAUDE.md, „CSS“).
 *
 *   php bin/css.php           baut die Datei
 *   php bin/css.php --check   prüft Quellen und ob die gebaute Datei aktuell ist, Exit 1 bei Fehlern (CI)
 *
 * Ohne Abhängigkeiten, damit es überall läuft, wo PHP läuft.
 */

declare(strict_types=1);

const ROOT = __DIR__.'/..';
const SOURCE_DIR = ROOT.'/resources/css';
const TARGET = ROOT.'/resources/dist/wm-ui.css';

/**
 * Reihenfolge der Quellen = Reihenfolge in der gebauten Datei. Spätere gewinnen bei gleicher Spezifität: erst Filament
 * allgemein, dann Tabellen und Formulare, dann die eigenen Bausteine, zuletzt ganze Seiten.
 */
const SOURCES = [
    'filament',      // Anpassungen an Filament, die überall gelten (Knöpfe, Menüs, Reiter, Seitenkopf)
    'tabellen',      // Tabellen: Klick auf die Zeile, Gruppenkopf, Werkzeugleiste, Filter, Karten am Handy, Kopfzeile
    'formulare',     // Formularfelder: Datum und Zeitraum, Auswahlfelder, Zeilen-Editor, Regler
    'bausteine',     // eigene Bausteine: Kacheln, Listen, Summen, Ansicht mit Seitenspalte, Notizen …
    'zeiterfassung', // Uhr oben rechts mit Fenster
    'ressourcen',    // Seite „Ressourcen“: Wochenraster und Zeitplan
    'kalender',      // Seite „Kalender“
    'uebersichten',  // „Mein Tag“, Übersicht der Agentur, Stammdaten, Teamkalender
];

/** Erlaubte Stufen für @media, wie in Filament (Tailwind: sm, md, lg, xl, 2xl). Andere Werte nur in ALLOWED_EXTRA. */
const BREAKPOINTS = ['40rem', '48rem', '64rem', '80rem', '96rem'];

/** Abweichende Stufen mit Grund. */
const ALLOWED_EXTRA = [
    '67.5rem', '87.5rem', '110rem', // Kacheln (MediaGallery): kurz nach dem Sprung auf 2, 3 bzw. 4 Spalten
    '100rem',                       // Kalender: höhere Monatszellen auf großen Bildschirmen
];

/**
 * Durchgezählte Klassen, die sonst ein style-Attribut bräuchten (DesignRules verbietet das). In der Quelle steht an
 * ihrer Stelle der Kommentar „erzeugt: <name>“.
 *
 * @return array<string, list<string>>
 */
function generated(): array
{
    $calendar = [];
    foreach (range(0, 95) as $n) {
        $calendar[] = ".wm-calendar-from-{$n} { grid-row-start: ".($n + 1).'; }';
    }
    foreach (range(1, 96) as $n) {
        $calendar[] = ".wm-calendar-span-{$n} { grid-row-end: span {$n}; }";
    }
    foreach (range(1, 60) as $n) {
        $calendar[] = ".wm-calendar-x-{$n} { grid-column-start: {$n}; }";
        $calendar[] = ".wm-calendar-w-{$n} { grid-column-end: span {$n}; }";
    }
    foreach (range(1, 24) as $n) {
        $hour = "--wmc-hour: max(3rem, calc(var(--wmc-body, 38rem) / {$n}));";
        $calendar[] = ".wm-calendar-rows-{$n} { {$hour} grid-template-rows: repeat(".($n * 4).', calc(var(--wmc-hour) / 4)); }';
        $calendar[] = ".wm-calendar-hours-{$n} { {$hour} grid-template-rows: repeat({$n}, var(--wmc-hour)); }";
    }
    foreach (range(1, 40) as $n) {
        $calendar[] = ".wm-calendar-cols-{$n} { min-width: calc(3.5rem + {$n} * 7.5rem); }";
        $calendar[] = ".wm-calendar-cols-{$n} .wm-calendar-row { grid-template-columns: 3.5rem repeat({$n}, minmax(7.5rem, 1fr)); }";
    }

    $resources = [];
    foreach (range(1, 12) as $n) {
        $resources[] = ".wm-resource-from-{$n} { grid-column-start: ".($n + 1).'; }';
    }
    foreach (range(1, 12) as $n) {
        $resources[] = ".wm-resource-span-{$n} { grid-column-end: span {$n}; }";
    }

    return ['kalender-raster' => $calendar, 'ressourcen-raster' => $resources];
}

/** Datei lesen, Zeilenenden wie im Repo (Git macht unter Windows sonst CRLF daraus). */
function read(string $path): string
{
    return str_replace("\r\n", "\n", (string) file_get_contents($path));
}

function build(): string
{
    $generated = generated();
    $out = <<<'CSS'
        /*
         * Gemeinsames Design der Filament-Plattformen von wurster medien. Liegt ohne Layer und geht damit vor Filament
         * (@layer components). Wird als Filament-Asset ausgeliefert (UiServiceProvider, php artisan filament:assets).
         *
         * Erzeugt mit `php bin/css.php` aus resources/css: hier nichts von Hand ändern.
         */

        CSS;

    foreach (SOURCES as $name) {
        $css = read(SOURCE_DIR."/{$name}.css");
        $css = preg_replace_callback(
            '~/\* erzeugt: ([a-z-]+) \*/~',
            fn (array $m): string => isset($generated[$m[1]])
                ? implode("\n", $generated[$m[1]])
                : throw new RuntimeException("{$name}.css: unbekannter Block „{$m[1]}“"),
            $css,
        );
        $out .= "\n/* ".str_repeat('=', 40)." {$name}.css ".str_repeat('=', 40)." */\n\n".rtrim($css)."\n";
    }

    return $out;
}

/** Kommentare durch Leerzeichen, Zeichenketten durch ihre Prüfsumme ersetzen; Zeilen bleiben erhalten. */
function code(string $css): string
{
    return preg_replace_callback(
        '~/\*.*?\*/|"(?:\\\\.|[^"\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\n])*\'~s',
        fn (array $m): string => str_starts_with($m[0], '/*')
            ? preg_replace('/[^\n]/', ' ', $m[0])
            : '"'.hash('crc32b', $m[0]).'"',
        $css,
    );
}

/**
 * Breakpoints in rem und in Bereichsschreibweise: „width >= X“ ab X, „width < X“ darunter, ohne Krücken wie 79.99rem.
 *
 * @return list<string>
 */
function checkQuery(string $at, string $kind, string $condition): array
{
    $problems = [];
    if (preg_match('/\b(min|max)-(width|height)\s*:/', $condition)) {
        $problems[] = "{$at}: Bereichsschreibweise statt min-/max-width, z. B. (width >= 40rem) oder (width < 40rem)";
    }
    if (preg_match('/\d(px|em)\b/', $condition)) {
        $problems[] = "{$at}: Breakpoints in rem";
    }
    if (preg_match('/\d\.9+rem/', $condition)) {
        $problems[] = "{$at}: keine Krücke mit .99, „width < X“ schließt X schon aus";
    }
    if (preg_match('/width\s*<=|>\s*width/', $condition)) {
        $problems[] = "{$at}: darunter heißt „width < X“, nicht „<=“";
    }
    if ($kind === 'media') {
        preg_match_all('/([\d.]+rem)/', $condition, $values);
        foreach ($values[1] as $value) {
            if (! in_array($value, [...BREAKPOINTS, ...ALLOWED_EXTRA], true)) {
                $problems[] = "{$at}: Breakpoint {$value} ist keine der Stufen (".implode(', ', BREAKPOINTS).'), sonst in bin/css.php mit Grund eintragen';
            }
        }
    }

    return $problems;
}

/** @return list<string> */
function check(string $name, string $css): array
{
    $problems = [];
    $code = code($css);
    $lines = explode("\n", $code);

    foreach ($lines as $i => $line) {
        $at = "{$name}.css:".($i + 1);
        $trimmed = trim($line);

        /** Eine Deklaration je Zeile, Blöcke öffnen am Zeilenende. */
        if (preg_match('/\{\s*\S/', $trimmed) || substr_count($trimmed, ';') > 1 || preg_match('/;\s*\S/', $trimmed)) {
            $problems[] = "{$at}: eine Deklaration je Zeile, „{“ am Zeilenende";
        }

    }

    /** Kommentare erklären das Warum; wer es wann wollte und die Version stehen im Commit. */
    preg_match_all('~/\*.*?\*/~s', $css, $comments, PREG_OFFSET_CAPTURE);
    foreach ($comments[0] as [$comment, $offset]) {
        $at = "{$name}.css:".(substr_count(substr($css, 0, $offset), "\n") + 1);
        if (preg_match('/\bv\d+\.\d+\.\d+\b|\b\d{1,2}\.\s?\d{1,2}\.\s?20\d\d\b/u', $comment)) {
            $problems[] = "{$at}: Version oder Datum im Kommentar, gehört in die Commit-Nachricht";
        }
    }

    /** Jeder Selektor einmal je Kontext (@media …), sonst muss man beide Stellen kennen. */
    $stack = [];
    $seen = [];
    $buffer = '';
    $length = strlen($code);
    for ($i = 0; $i < $length; $i++) {
        $char = $code[$i];
        if ($char === '{') {
            $prelude = trim(preg_replace('/\s+/', ' ', $buffer));
            if (preg_match('/^@(media|container)\b(.*)$/', $prelude, $m)) {
                $at = "{$name}.css:".(substr_count(substr($code, 0, $i), "\n") + 1);
                array_push($problems, ...checkQuery($at, $m[1], $m[2]));
            }
            $inKeyframes = array_filter($stack, fn (string $s): bool => str_starts_with($s, '@keyframes'));
            if (! str_starts_with($prelude, '@') && $inKeyframes === []) {
                $key = implode(' | ', array_filter($stack, fn (string $s): bool => str_starts_with($s, '@')))." | {$prelude}";
                $line = substr_count(substr($code, 0, $i), "\n") + 1;
                if (isset($seen[$key])) {
                    $problems[] = "{$name}.css:{$line}: „{$prelude}“ steht schon in Zeile {$seen[$key]}, dort ergänzen";
                } else {
                    $seen[$key] = $line;
                }
            }
            $stack[] = $prelude;
            $buffer = '';
        } elseif ($char === '}') {
            array_pop($stack);
            $buffer = '';
        } elseif ($char === ';') {
            $buffer = '';
        } else {
            $buffer .= $char;
        }
    }

    return $problems;
}

$checkOnly = in_array('--check', $argv, true);

$present = array_map(fn (string $f): string => basename($f, '.css'), glob(SOURCE_DIR.'/*.css') ?: []);
$problems = [];
foreach (array_diff($present, SOURCES) as $extra) {
    $problems[] = "resources/css/{$extra}.css fehlt in SOURCES (bin/css.php)";
}
foreach (array_diff(SOURCES, $present) as $missing) {
    $problems[] = "resources/css/{$missing}.css fehlt";
}

if ($problems === []) {
    foreach (SOURCES as $name) {
        array_push($problems, ...check($name, read(SOURCE_DIR."/{$name}.css")));
    }

    /** Selektoren über Dateien hinweg: dieselbe Regel gehört in eine Datei. */
    $owners = [];
    foreach (SOURCES as $name) {
        $code = code(read(SOURCE_DIR."/{$name}.css"));
        preg_match_all('/^([^@\s{}][^{};]*)\{\s*$/m', $code, $m);
        foreach (array_unique(array_map(fn (string $s): string => trim(preg_replace('/\s+/', ' ', $s)), $m[1])) as $selector) {
            if (preg_match('/^(from|to|\d+%)$/', $selector)) {
                continue;
            }
            if (isset($owners[$selector]) && $owners[$selector] !== $name) {
                $problems[] = "„{$selector}“ steht in {$owners[$selector]}.css und {$name}.css, in eine Datei zusammenführen";
            }
            $owners[$selector] ??= $name;
        }
    }
}

if (array_diff(SOURCES, $present) !== []) {
    fwrite(STDERR, implode("\n", $problems)."\n");
    exit(1);
}

$built = build();

if ($checkOnly) {
    if (! is_file(TARGET) || read(TARGET) !== $built) {
        $problems[] = 'resources/dist/wm-ui.css ist nicht aktuell: php bin/css.php ausführen und mit committen';
    }
} else {
    file_put_contents(TARGET, $built);
    echo 'resources/dist/wm-ui.css gebaut ('.substr_count($built, "\n")." Zeilen).\n";
}

if ($problems !== []) {
    fwrite(STDERR, implode("\n", $problems)."\n\n".count($problems)." Probleme, Regeln in CLAUDE.md („CSS“).\n");
    exit(1);
}

echo "CSS in Ordnung.\n";
