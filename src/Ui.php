<?php

namespace WursterMedien\Ui;

use Filament\Actions\Action;
use Filament\Forms\Components\Builder;
use Filament\Forms\Components\DateTimePicker;
use Filament\Forms\Components\Repeater;
use Filament\Forms\View\FormsIconAlias;
use Filament\Pages\BasePage;
use Filament\Panel;
use Filament\Support\Colors\Color;
use Filament\Support\Enums\Width;
use Filament\Support\Facades\FilamentIcon;
use Filament\Tables\Contracts\HasTable;
use Filament\Tables\Enums\FiltersLayout;
use Filament\Tables\Table;
use Filament\Tables\View\TablesIconAlias;
use Filament\Tables\View\TablesRenderHook;
use Filament\View\PanelsRenderHook;
use Illuminate\Contracts\Support\Htmlable;
use Illuminate\Support\HtmlString;

/**
 * Das eine Design aller Filament-Plattformen. Gleich für alle: Farben, Knöpfe (ActionStyle), Klick auf die Zeile
 * (RowClick), Filter in der Werkzeugleiste, Datumsauswahl und Zeitraum. Je Plattform bleiben Logo, Name und Fachliches.
 */
final class Ui
{
    /** Primärfarbe wurster medien: Teal wie auf der Agentur-Website (Tailwind Teal 500). */
    public const string PRIMARY_COLOR = '#14b8a6';

    /** Zelle einer Tabelle mit ->stackedOnMobile(), die am Handy ohne Beschriftung steht: ->extraCellAttributes(['class' => Ui::PLAIN_CELL]). */
    public const string PLAIN_CELL = 'wm-cell-plain';

    /** Gemeinsame Einstellungen eines Panels, jeder Panel-Provider ruft sie über ->tap(Ui::panel(...)) auf. */
    public static function panel(Panel $panel): Panel
    {
        return $panel
            /** Initialen als eigenes SVG statt ui-avatars.com, damit keine Namen an einen fremden Dienst gehen. */
            ->defaultAvatarProvider(InitialsAvatarProvider::class)
            ->maxContentWidth(Width::Full)
            ->colors([
                'primary' => Color::Teal,
                'gray' => Color::Zinc,
            ])
            ->renderHook(TablesRenderHook::TOOLBAR_GROUPING_SELECTOR_AFTER, fn (): string => ToolbarFilters::render())
            ->renderHook(PanelsRenderHook::SIMPLE_LAYOUT_START, fn (): string => view('filament.partials.guest-theme-switcher')->render());
    }

    /** Grundeinstellungen der Komponenten, einmal beim Start (UiServiceProvider). */
    public static function configure(): void
    {
        /** Feste Farben und Icons je Art eines Buttons (Bearbeiten, Löschen …), siehe ActionStyle. */
        ActionStyle::registerColors();
        ActionStyle::configureBuiltInActions();

        /**
         * Knöpfe unter langen Formularen („Speichern“, „Anlegen“) laufen beim Scrollen am unteren Rand mit (v0.2.57, Simon 19.11.2026:
         * „als Regel, wenn es Sinn macht, so Buttons sticky machen“), damit man sie unter langen Masken nicht suchen muss. Gilt für alle
         * Seiten von Filament mit Formular-Knöpfen (Anlegen, Bearbeiten, Profil); eine Seite schaltet es mit stickyFormActions(false) ab.
         */
        BasePage::stickyFormActions();

        /**
         * Filter und Spaltenauswahl wirken sofort, ohne Knopf „Filter anwenden“. Filter stehen ohne Filter-Icon direkt in
         * der Werkzeugleiste (ToolbarFilters). Sortierung und Gruppierung bleiben in der Sitzung, Filter nicht mehr (v0.2.80,
         * Simon 1.12.2026: „im Dashboard gibt es offene Posten, in der Liste nicht“): Seitenleiste und Links ohne Filter
         * holten still den Stand vom letzten Besuch zurück (eine Firma, eine andere Art). Filter stehen in der Adresse,
         * Zurück im Browser behält sie; ohne Filter in der Adresse gelten die Standardwerte der Tabelle.
         * Aktionen je Zeile erscheinen als Buttons statt als Links, Icon-Buttons bleiben.
         */
        Table::configureUsing(fn (Table $table): Table => $table
            ->modifyUngroupedRecordActionsUsing(fn (Action $action): Action => ($action->isLink() ? $action->button() : $action)
                ->extraAttributes(self::staysEnabledWhileLoading(...), merge: true))
            ->deferFilters(false)
            ->filtersLayout(FiltersLayout::Hidden)
            ->hiddenFilterIndicators()
            ->groupingDirectionSettingHidden()
            ->deferColumnManager(false)
            ->persistSortInSession()
            ->persistGroupInSession()
            ->emptyStateActions([
                Action::make('resetFiltersFromEmptyState')
                    ->label('Filter zurücksetzen')
                    ->tap(ActionStyle::Secondary)
                    ->visible(fn (HasTable $livewire): bool => ToolbarFilters::differFromDefaults($livewire))
                    ->action(fn (HasTable $livewire) => $livewire->resetTableFiltersForm()),
            ])
            ->reorderRecordsTriggerAction(fn (Action $action, bool $isReordering): Action => $action
                ->button()
                ->label($isReordering ? 'Fertig' : 'Reihenfolge ändern')
                ->tap($isReordering ? ActionStyle::Confirm : ActionStyle::Secondary)));

        /** „… hinzufügen“ unter Repeatern und Bausteinen (Builder) ist ein Anlegen (ActionStyle::Create). */
        Repeater::configureUsing(fn (Repeater $repeater): Repeater => $repeater
            ->addAction(fn (Action $action): Action => $action->tap(ActionStyle::Create)));
        Builder::configureUsing(fn (Builder $builder): Builder => $builder
            ->addAction(fn (Action $action): Action => $action->tap(ActionStyle::Create)));

        /**
         * Datumsauswahl immer ohne Browser-Picker und mit deutschem Format (nicht je Feld setzen). Sie bekommt Pfeile für
         * die Monate, „Heute“, „Leeren“ (ohne Pflicht) und einen deutlich markierten heutigen Tag (wm-ui.js). Das Datum
         * lässt sich auch eintippen (12.11.2026, 12.11.26, 121126 …; Simon, 12.11.2026), außer das Feld ist gesperrt.
         */
        DateTimePicker::configureUsing(fn (DateTimePicker $picker): DateTimePicker => $picker
            ->native(false)
            ->displayFormat(fn (DateTimePicker $component): string => $component->hasTime() ? 'd.m.Y H:i' : 'd.m.Y')
            ->extraAlpineAttributes(
                fn (DateTimePicker $component): array => $component->isNative() ? [] : [
                    /** Ohne doppelte Anführungszeichen: Filament schreibt das Attribut ungeschützt ins HTML. */
                    'x-init' => sprintf(
                        'window.WmDatePicker?.enhance($el, $data, $watch, { clearable: %s, typeable: %s, time: %s })',
                        $component->isRequired() ? 'false' : 'true',
                        $component->isDisabled() || $component->isReadOnly() ? 'false' : 'true',
                        $component->hasTime() ? 'true' : 'false',
                    ),
                ],
                merge: true,
            ));

        /**
         * Ziehgriff jeder sortierbaren Liste (Repeater, Bausteine, Schlüssel-Wert, Tabellen) mit sechs Punkten wie heute üblich statt
         * Pfeilen hoch und runter (Simon, 15.12.2026: „nutzt man zum verschieben nicht inzwischen eher das icon?“). Heroicons hat
         * keinen solchen Griff, deshalb ein eigenes SVG.
         */
        FilamentIcon::register(array_fill_keys([
            FormsIconAlias::COMPONENTS_REPEATER_ACTIONS_REORDER,
            FormsIconAlias::COMPONENTS_BUILDER_ACTIONS_REORDER,
            FormsIconAlias::COMPONENTS_KEY_VALUE_ACTIONS_REORDER,
            TablesIconAlias::REORDER_HANDLE,
        ], self::dragHandleIcon()));
    }

    /** Sechs Punkte in zwei Spalten, in der Farbe des Textes und so groß wie die anderen Icons. */
    public static function dragHandleIcon(): Htmlable
    {
        return new HtmlString('<svg class="wm-drag-handle" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" data-slot="icon">'
            .'<circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/>'
            .'<circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>');
    }

    /**
     * Knöpfe je Zeile, die einen Dialog öffnen, bleiben beim Laden kräftig: Filament hängt an sie
     * `wire:loading.class="fi-disabled"` ohne `wire:target`, Livewire nimmt dann den Namen `mountAction` als Ziel, und jeder
     * Dialog-Knopf der Tabelle wurde blass, sobald irgendein Dialog öffnete. Ein eigenes `wire:target` lässt Filament nicht
     * zu (sein leerer Wert gewinnt beim Zusammenführen), Klassen hängt es an: `fi-force-enabled` hebt das Blasse auf. Der
     * geklickte Knopf zeigt weiter seinen Kreisel, wirklich gesperrte Knöpfe bleiben blass.
     *
     * @return array<string, string>
     */
    public static function staysEnabledWhileLoading(Action $action): array
    {
        return ! $action->isDisabled() && str_starts_with((string) $action->getLivewireClickHandler(), 'mountAction(') ? ['class' => 'fi-force-enabled'] : [];
    }
}
