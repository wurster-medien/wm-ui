/* Datumsauswahl (WmDatePicker) und Zeitraum (wmDateRangePicker), siehe UiServiceProvider. */
window.WmDatePicker ??= (() => {
    const ICONS = {
        previous: 'M11.78 5.22a.75.75 0 0 1 0 1.06L8.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z',
        next: 'M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z',
    }

    function makeButton(className, label, content) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = className
        button.title = label
        button.setAttribute('aria-label', label)
        button.innerHTML = content

        return button
    }

    function navButton(direction, label) {
        const button = makeButton(
            'wm-dp-nav',
            label,
            `<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="${ICONS[direction]}"/></svg>`,
        )
        button.dataset.hubDpNav = direction

        return button
    }

    /**
     * Getipptes Datum lesen: 12.11.2026, 12.11.26, 1.2.26, 12.11. (dieses Jahr), 12112026, 121126, auch mit / oder -
     * statt Punkt und mit Uhrzeit dahinter („12.11.2026 14:30“). Liefert { year, month, day, hour, minute } oder null.
     */
    function parseTyped(text) {
        const time = '(?:[\\s,]+(\\d{1,2})[:.](\\d{2}))?'
        const value = text.trim()
        const match = value.match(new RegExp(`^(\\d{1,2})[./-](\\d{1,2})(?:[./-](\\d{4}|\\d{2})?)?${time}$`))
            ?? value.match(new RegExp(`^(\\d{2})(\\d{2})(\\d{4}|\\d{2})${time}$`))

        if (! match) {
            return null
        }

        const [, day, month, year, hour, minute] = match
        const result = {
            year: year === undefined ? new Date().getFullYear() : Number(year) + (year.length === 2 ? 2000 : 0),
            month: Number(month),
            day: Number(day),
            hour: hour === undefined ? null : Number(hour),
            minute: minute === undefined ? null : Number(minute),
        }
        const check = new Date(Date.UTC(result.year, result.month - 1, result.day))

        if (check.getUTCMonth() !== result.month - 1 || check.getUTCDate() !== result.day) {
            return null
        }

        if (result.hour !== null && (result.hour > 23 || result.minute > 59)) {
            return null
        }

        return result
    }

    /**
     * Feld zum Eintippen (Simon, 12.11.2026): Filament zeigt das Datum nur lesbar. Der Kalender folgt beim Tippen,
     * übernommen wird mit Enter oder beim Verlassen des Felds; Ungültiges zeigt Enter an, Verlassen setzt es zurück.
     * Rücktaste, Entfernen, Leertaste und Pfeile links/rechts bearbeiten den Text statt Filament auszulösen.
     */
    function makeTypeable(root, picker, watch, options) {
        const input = picker.$refs?.button ?? root.querySelector('.fi-fo-date-time-picker-display-text-input')
        const dayjs = window.dayjs

        if (! input || input.disabled || ! dayjs) {
            return
        }

        input.readOnly = false
        input.autocomplete = 'off'
        input.placeholder ||= options.time ? 'TT.MM.JJJJ hh:mm' : 'TT.MM.JJJJ'

        let dirty = false
        let hadFocus = false

        const toDate = (parsed) => {
            const pad = (number) => String(number).padStart(2, '0')

            return dayjs.utc(`${parsed.year}-${pad(parsed.month)}-${pad(parsed.day)}`).locale(picker.focusedDate?.locale() ?? 'de')
        }

        const reset = () => {
            dirty = false
            input.setCustomValidity('')
            picker.setDisplayText()
        }

        /** Übernimmt den getippten Text, true wenn er gültig war. */
        const commit = () => {
            if (input.value.trim() === '') {
                options.clearable ? picker.clearState() : reset()

                return true
            }

            const parsed = parseTyped(input.value)
            const date = parsed && toDate(parsed)

            if (! date || picker.dateIsDisabled(date)) {
                return false
            }

            if (options.time && parsed.hour !== null) {
                picker.hour = parsed.hour
                picker.minute = parsed.minute
                picker.second = 0
            }

            picker.focusedDate = date
            picker.setState(date)
            reset()

            return true
        }

        input.addEventListener('input', () => {
            dirty = true
            input.setCustomValidity('')

            const parsed = parseTyped(input.value)

            if (parsed) {
                picker.focusedDate = toDate(parsed)
            }
        })

        input.addEventListener('change', () => dirty && (commit() || reset()))

        root.addEventListener('keydown', (event) => {
            if (event.target !== input) {
                return
            }

            if (['Backspace', 'Delete', 'Clear', ' ', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                event.stopPropagation()

                return
            }

            /** Tab führt zum nächsten Feld, nicht in den offenen Kalender (der wird sofort unsichtbar). */
            if (event.key === 'Tab' && ! event.shiftKey && picker.isOpen()) {
                picker.closePanel()
                picker.$refs.panel.style.display = 'none'

                return
            }

            if (event.key !== 'Enter' || ! dirty) {
                return
            }

            event.preventDefault()
            event.stopPropagation()

            if (commit()) {
                picker.isOpen() && picker.closePanel(true)

                return
            }

            input.setCustomValidity(options.time ? 'Bitte als TT.MM.JJJJ hh:mm eingeben.' : 'Bitte als TT.MM.JJJJ eingeben.')
            input.reportValidity()
        }, true)

        input.addEventListener('mousedown', () => {
            hadFocus = document.activeElement === input
        })

        root.addEventListener('click', (event) => {
            if (event.target === input && picker.isOpen()) {
                event.stopPropagation()
            }
        }, true)

        root.addEventListener('click', (event) => {
            if (event.target !== input) {
                return
            }

            picker.focusGeneration++

            if (! hadFocus) {
                input.select()
            }
        })

        watch('state', () => {
            dirty = false
            input.setCustomValidity('')
        })
    }

    return {
        /**
         * @param {HTMLElement} root Element mit x-data="dateTimePickerFormComponent(…)"
         * @param {object} picker Daten der Filament-Komponente ($data)
         * @param {Function} watch $watch der Komponente (endet mit dem Element)
         * @param {object} options clearable: „Leeren“ anbieten (Feld ohne Pflicht), typeable: Datum eintippen,
         *                         time: mit Uhrzeit
         */
        enhance(root, picker, watch, options = {}) {
            const panel = root.querySelector('.fi-fo-date-time-picker-panel')
            const header = panel?.querySelector('.fi-fo-date-time-picker-panel-header')

            if (! header || root.dataset.wmDatePicker) {
                return
            }

            root.dataset.wmDatePicker = 'enhanced'

            const dayjs = window.dayjs
            const now = () => (dayjs.tz ? dayjs().tz(dayjs.tz.guess()) : dayjs())
            const focused = () => picker.focusedDate ?? now()
            const shift = (amount, unit) => {
                picker.focusedDate = focused().add(amount, unit)
            }

            const previous = navButton('previous', 'Vorheriger Monat')
            const next = navButton('next', 'Nächster Monat')
            previous.addEventListener('click', (event) => shift(-1, event.shiftKey ? 'year' : 'month'))
            next.addEventListener('click', (event) => shift(1, event.shiftKey ? 'year' : 'month'))
            header.prepend(previous)
            const year = document.createElement('select')
            year.className = 'fi-fo-date-time-picker-month-select wm-dp-year'
            year.setAttribute('aria-label', 'Jahr')
            year.addEventListener('change', () => {
                const date = focused()
                const target = date.date(1).year(Number(year.value))
                picker.focusedDate = target.date(Math.min(date.date(), target.daysInMonth()))
            })
            header.querySelector('.fi-fo-date-time-picker-year-input').after(year)
            header.append(next)

            let yearRange = ''
            const updateYears = (shown, min, max) => {
                const from = Math.min(shown, Math.max(shown - 10, min?.year() ?? -Infinity))
                const until = Math.max(shown, Math.min(shown + 10, max?.year() ?? Infinity))

                if (yearRange !== `${from}-${until}`) {
                    yearRange = `${from}-${until}`
                    year.replaceChildren(...Array.from({ length: until - from + 1 }, (_, index) => new Option(from + index, from + index)))
                }

                year.value = shown
            }

            const footer = document.createElement('div')
            footer.className = 'wm-dp-footer'

            const today = makeButton('wm-dp-action', 'Heute', 'Heute')
            today.dataset.hubDpAction = 'today'
            today.addEventListener('click', () => {
                const date = now()
                picker.focusedDate = date

                if (! picker.dateIsDisabled(date)) {
                    picker.selectDate()
                }
            })
            footer.append(today)

            const clear = makeButton('wm-dp-action', 'Auswahl entfernen', 'Leeren')
            clear.dataset.hubDpAction = 'clear'
            clear.hidden = true
            clear.addEventListener('click', () => {
                picker.clearState()

                if (picker.isOpen()) {
                    picker.togglePanelVisibility()
                }
            })

            if (options.clearable) {
                footer.append(clear)
            }

            panel.append(footer)

            if (options.typeable) {
                makeTypeable(root, picker, watch, options)
            }

            root.addEventListener('keydown', (event) => {
                if (! ['PageUp', 'PageDown'].includes(event.key) || ! picker.isOpen()) {
                    return
                }

                event.preventDefault()
                shift(event.key === 'PageUp' ? -1 : 1, event.shiftKey ? 'year' : 'month')
            })

            const update = () => {
                const month = focused()
                const min = picker.getMinDate()
                const max = picker.getMaxDate()

                previous.disabled = !! min && month.subtract(1, 'month').endOf('month').isBefore(min, 'day')
                next.disabled = !! max && month.add(1, 'month').startOf('month').isAfter(max, 'day')
                updateYears(month.year(), min, max)

                const date = now()
                const selectable = ! picker.dateIsDisabled(date)
                today.title = `Heute, ${date.format('DD.MM.YYYY')}` + (selectable ? '' : ' (hier nicht wählbar)')

                clear.hidden = ! picker.state
            }

            watch('focusedDate', update)
            watch('state', update)
            setTimeout(update)
        },
    }
})()

/**
 * Zeitraum in einem Feld (x-date-range-picker). Werte als Y-m-d-Text, gerechnet mit Date in der Zeit des Browsers.
 * Klick 1 = Beginn, Klick 2 = Ende (früher als der Beginn: neuer Beginn). Übernommen wird mit dem Ende oder beim
 * Schließen (dann nur der Beginn), vorher bleibt alles im Entwurf.
 */
;(() => {
    const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
    const pad = (number) => String(number).padStart(2, '0')
    const isoOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    const normalize = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null)
    const utcOf = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
    const formatDay = (iso, withYear = true) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.` + (withYear ? iso.slice(0, 4) : '')

    const register = () => window.Alpine.data('wmDateRangePicker', ({ start, end, min = null, max = null, endOptional = false, placeholder = 'Zeitraum wählen' }) => ({
        start,
        end,
        min: normalize(min),
        max: normalize(max),
        endOptional,
        placeholder,
        draftStart: null,
        draftEnd: null,
        picking: false,
        hovered: null,
        today: isoOf(new Date()),
        viewYear: new Date().getFullYear(),
        viewMonth: new Date().getMonth(),
        months: MONTHS,

        init() {
            this.reset()
            this.$watch('start', () => this.picking || this.reset())
            this.$watch('end', () => this.picking || this.reset())

            this.$nextTick(() => {
                const panel = this.$refs.panel
                const close = panel.close

                panel.close = (...args) => {
                    const result = close.apply(panel, args)
                    this.finish()

                    return result
                }
            })
        },

        reset() {
            this.draftStart = normalize(this.start)
            this.draftEnd = normalize(this.end)
            this.picking = false
            this.hovered = null
        },

        isOpen() {
            return !! this.$refs.panel?._x_isShown
        },

        toggle() {
            if (! this.isOpen()) {
                this.reset()
                this.show(this.draftStart ?? this.clamp(this.today))
            }

            this.$refs.panel.toggle(this.$refs.button)
        },

        show(iso) {
            this.viewYear = Number(iso.slice(0, 4))
            this.viewMonth = Number(iso.slice(5, 7)) - 1
        },

        clamp(iso) {
            if (this.min && iso < this.min) {
                return this.min
            }

            return this.max && iso > this.max ? this.max : iso
        },

        shiftMonth(months) {
            const date = new Date(this.viewYear, this.viewMonth + months, 1)
            this.viewYear = date.getFullYear()
            this.viewMonth = date.getMonth()
        },

        canShift(direction) {
            if (direction < 0) {
                return ! this.min || isoOf(new Date(this.viewYear, this.viewMonth, 0)) >= this.min
            }

            return ! this.max || isoOf(new Date(this.viewYear, this.viewMonth + 1, 1)) <= this.max
        },

        get years() {
            const from = Math.min(this.viewYear, Math.max(this.viewYear - 10, this.min ? Number(this.min.slice(0, 4)) : -Infinity))
            const until = Math.max(this.viewYear, Math.min(this.viewYear + 10, this.max ? Number(this.max.slice(0, 4)) : Infinity))

            return Array.from({ length: until - from + 1 }, (_, index) => from + index)
        },

        get cells() {
            const first = new Date(this.viewYear, this.viewMonth, 1)
            const offset = (first.getDay() + 6) % 7
            const days = new Date(this.viewYear, this.viewMonth + 1, 0).getDate()
            const count = Math.ceil((offset + days) / 7) * 7

            return Array.from({ length: count }, (_, index) => {
                const date = new Date(this.viewYear, this.viewMonth, 1 - offset + index)

                return { iso: isoOf(date), day: date.getDate(), outside: date.getMonth() !== this.viewMonth }
            })
        },

        isDisabled(iso) {
            return !! ((this.min && iso < this.min) || (this.max && iso > this.max))
        },

        /** Ende des Bereichs zum Hervorheben: beim Wählen der Tag unter der Maus. */
        get rangeEnd() {
            if (! this.picking) {
                return this.draftEnd
            }

            return this.hovered && this.hovered >= this.draftStart ? this.hovered : null
        },

        dayClasses(cell) {
            const from = this.draftStart
            const until = this.rangeEnd
            const isRange = !! (from && until && until !== from)

            return {
                'fi-fo-date-time-picker-calendar-day-today': cell.iso === this.today,
                'fi-selected': cell.iso === from || cell.iso === until,
                'fi-focused': cell.iso === this.hovered,
                'fi-disabled': this.isDisabled(cell.iso),
                'wm-dp-outside': cell.outside,
                'wm-drp-in-range': isRange && cell.iso > from && cell.iso < until,
                'wm-drp-range-start': isRange && cell.iso === from,
                'wm-drp-range-end': isRange && cell.iso === until,
            }
        },

        pick(cell) {
            if (this.isDisabled(cell.iso)) {
                return
            }

            if (cell.outside) {
                this.show(cell.iso)
            }

            if (! this.picking || ! this.draftStart || cell.iso < this.draftStart) {
                this.draftStart = cell.iso
                this.draftEnd = null
                this.picking = true

                return
            }

            this.draftEnd = cell.iso
            this.picking = false
            this.commit()
            this.$refs.panel.close()
        },

        pickToday() {
            this.show(this.today)
            this.pick({ iso: this.today, outside: false })
        },

        clear() {
            this.draftStart = null
            this.draftEnd = null
            this.picking = false
            this.commit()
            this.$refs.panel.close()
        },

        /** Beim Schließen mitten in der Auswahl gilt der Beginn allein. */
        finish() {
            if (this.picking) {
                this.picking = false
                this.commit()
            }

            this.hovered = null
        },

        commit() {
            this.start = this.draftStart
            this.end = this.draftEnd
        },

        get hasValue() {
            return !! (this.draftStart || this.draftEnd)
        },

        get text() {
            const from = this.draftStart
            const until = this.draftEnd

            if (from && until) {
                return `${formatDay(from, from.slice(0, 4) !== until.slice(0, 4))} – ${formatDay(until)}`
            }

            if (from) {
                return this.endOptional ? `ab ${formatDay(from)}` : `${formatDay(from)} – …`
            }

            return until ? `bis ${formatDay(until)}` : this.placeholder
        },

        get daysText() {
            if (! this.draftStart || ! this.draftEnd) {
                return ''
            }

            const days = Math.round((utcOf(this.draftEnd) - utcOf(this.draftStart)) / 86400000) + 1

            return days === 1 ? '1 Tag' : `${days} Tage`
        },

        get hint() {
            if (! this.picking) {
                return ''
            }

            return this.endOptional ? 'Ende wählen (optional)' : 'Ende wählen'
        },

        get todayTitle() {
            return `Heute, ${formatDay(this.today)}` + (this.isDisabled(this.today) ? ' (hier nicht wählbar)' : '')
        },
    }))

    if (window.Alpine) {
        register()
    } else {
        document.addEventListener('alpine:init', register)
    }
})()

/*
 * Ganze Zeile klickbar wie in Filament-Tabellen (RowClick, Simon 9.11.2026): Ein Klick in eine Tabellenzeile oder ein Element
 * mit data-wm-row, das ein <x-row-open> enthält, öffnet dessen Ziel. Knöpfe, Links, Felder und Menüs behalten ihr eigenes
 * Ziel, markierter Text öffnet nichts.
 */
;(() => {
    if (window.wmRowOpen) {
        return
    }

    window.wmRowOpen = true

    const OWN_TARGETS = 'a, button, input, select, textarea, label, summary, [role="button"], [contenteditable], .fi-dropdown-panel, .fi-modal'

    document.addEventListener('click', (event) => {
        const target = event.target

        if (event.defaultPrevented || event.button !== 0 || ! (target instanceof Element) || target.closest(OWN_TARGETS)) {
            return
        }

        const row = target.closest('[data-wm-row], tr')
        const opener = row?.querySelector('.wm-row-open')

        if (! opener || window.getSelection()?.toString()) {
            return
        }

        opener.click()
    })

    /*
     * Links im Inhalt einer Filament-Tabelle, deren Zeile ein Fenster öffnet (Simon, 10.11.2026: Links unter dem Titel der
     * To-Dos öffneten „Bearbeiten“): Filament legt dann jede Zelle in einen <button wire:click.prevent.stop>, der den Klick
     * auf den Link schluckt. Erreicht der Klick den Link, endet er dort, der Browser folgt ihm (auch mit Strg/⌘ oder
     * target). Eigene Handler am Link laufen weiter, nur der Knopf der Zelle bekommt ihn nicht.
     */
    document.addEventListener('click', (event) => {
        const target = event.target
        const link = target instanceof Element ? target.closest('a[href]') : null

        if (! link || ! link.parentElement?.closest('button.fi-ta-col, button.fi-ta-record-content')) {
            return
        }

        link.addEventListener('click', (linkEvent) => linkEvent.stopPropagation(), { once: true })
    }, true)
})()

/*
 * Bereich markieren mit Shift auf der ganzen Zeile (Simon, 27.11.2026: „wie man es sonst auch kann“): Die Zeilen der Filament-Tabellen
 * öffnen ihren Eintrag (RowClick), Shift-Klick auf diesen Link öffnete ein neues Fenster. In Tabellen mit Haken wirkt Shift-Klick auf
 * eine Zeile wie Shift-Klick auf ihren Haken: Filament markiert alles vom zuletzt angeklickten Haken bis hierher (handleCheckboxClick
 * in table.js) bzw. nimmt es heraus. Strg/⌘ öffnen weiter im neuen Tab, Knöpfe, Felder und Menüs der Zeile behalten ihren Klick,
 * Shift markiert dabei keinen Text.
 */
;(() => {
    if (window.wmRowRangeSelect) {
        return
    }

    window.wmRowRangeSelect = true

    const OWN_TARGETS = 'input, select, textarea, label, summary, [role="button"], [contenteditable], .fi-ta-actions, .fi-dropdown-panel, .fi-modal, button:not(.fi-ta-col):not(.fi-ta-record-content)'

    /** Die Zeile einer Tabelle mit Haken, in die ein Shift-Klick fällt, sonst null. */
    const selectableRow = (event) => {
        const target = event.target

        if (! event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.button !== 0 || ! (target instanceof Element) || target.closest(OWN_TARGETS)) {
            return null
        }

        const row = target.closest('.fi-ta-row, .fi-ta-record')

        return row?.closest('.fi-ta')?.querySelector('.fi-ta-record-checkbox') ? row : null
    }

    document.addEventListener('mousedown', (event) => {
        if (selectableRow(event)) {
            event.preventDefault()
        }
    }, true)

    document.addEventListener('click', (event) => {
        const row = selectableRow(event)

        if (! row) {
            return
        }

        event.preventDefault()
        event.stopImmediatePropagation()

        const checkbox = row.querySelector('.fi-ta-record-checkbox')

        if (checkbox && ! checkbox.disabled) {
            checkbox.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true, view: window }))
        }
    }, true)
})()

/*
 * Auf- und zugeklappte Gruppen bleiben (Simon, 18.12.2026: „merken, ob gruppe offen/geschlossen ist“): Filament hält sie nur
 * im Browser (groupVisibility in filamentTable) und vergisst sie beim Neuladen. Nach jedem Klick auf einen Gruppenkopf steht
 * die Liste im localStorage, beim Laden kommt sie zurück. Je Seite (UUIDs zählen nicht, alle Firmen teilen sich eine Seite),
 * Livewire-Komponente und Grundstellung: groupVisibility nennt die Ausnahmen von der Grundstellung, und eine Seite, die
 * Gruppen gezielt aufklappt (Posten einer Firma), hat eine andere Grundstellung und damit einen eigenen Stand.
 */
;(() => {
    if (window.wmGroupMemory) {
        return
    }

    window.wmGroupMemory = true

    const STORAGE_KEY = 'wm-table-groups'
    const MAX_ENTRIES = 200
    const TOGGLE = '[x-on\\:click*="toggleCollapseGroup"]'
    const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
    // Nie Titel einer Gruppe: ist er zugeklappt, sind Gruppen ohne Ausnahme zugeklappt.
    const PROBE = '\u0000wm-probe'

    const read = () => {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}
        } catch {
            return {}
        }
    }

    const write = (entries) => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
        } catch {
            // Voller oder gesperrter Speicher: dann vergisst die Seite die Gruppen wie bisher.
        }
    }

    const dataOf = (table) => (table._x_dataStack && window.Alpine ? window.Alpine.$data(table) : null)

    const keyOf = (table, data) => {
        const component = table.closest('[wire\\:id]')
        const tables = component ? [...component.querySelectorAll('.fi-ta')] : []

        return [
            location.pathname.replace(UUID, '*'),
            component?.getAttribute('wire:name') || '',
            Math.max(0, tables.indexOf(table)),
            data.isGroupCollapsed(PROBE) ? 'zu' : 'auf',
        ].join('|')
    }

    const restore = () => {
        const entries = read()

        document.querySelectorAll('.fi-ta').forEach((table) => {
            const data = dataOf(table)

            if (! data || table.wmGroupsRestored || typeof data.isGroupCollapsed !== 'function') {
                return
            }

            table.wmGroupsRestored = true
            const stored = entries[keyOf(table, data)]

            if (Array.isArray(stored)) {
                data.groupVisibility = [...stored]
            }
        })
    }

    document.addEventListener('click', (event) => {
        const toggle = event.target instanceof Element ? event.target.closest(TOGGLE) : null
        const table = toggle?.closest('.fi-ta')
        const data = table ? dataOf(table) : null

        if (! data || typeof data.isGroupCollapsed !== 'function') {
            return
        }

        const entries = read()
        const key = keyOf(table, data)

        delete entries[key]
        entries[key] = [...data.groupVisibility]

        const keys = Object.keys(entries)

        keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).forEach((old) => delete entries[old])
        write(entries)
    })

    // Nach dem Start von Alpine, nach jedem Seitenwechsel und wenn Livewire eine Tabelle neu einsetzt.
    document.addEventListener('alpine:initialized', () => queueMicrotask(restore))
    document.addEventListener('livewire:navigated', () => queueMicrotask(restore))
    document.addEventListener('livewire:init', () => window.Livewire.hook('morphed', () => queueMicrotask(restore)))
})()

/*
 * Abfragen im Hintergrund (wire:poll): Am Handy scheitert leicht eine, wenn es aufwacht oder die App wechselt, die nächste
 * klappt wieder. Dafür keine Meldung „Fehler beim Laden der Seite“ (Simon, 3.11.2026), die gilt nur, wenn jemand etwas
 * getan hat. Eine abgelaufene Sitzung lädt die Seite neu, statt die Fehlerseite über die Liste zu legen; der Status ist dabei
 * nicht immer 419, weil Laravel Anfragen der eigenen Seite auch ohne Token durchlässt. Fehler des Servers (5xx) bleiben sichtbar,
 * als Meldung (siehe unten).
 *
 * Filament fragt window.filamentErrorNotifications beim Scheitern ab und kennt keine Ausnahme für Abfragen. Darum läuft
 * dieser Teil über capture vor Filament, nimmt den Wert für diesen Durchlauf weg und setzt ihn gleich danach wieder.
 *
 * Update der Plattform (Simon, 25.11.2026: „oft sehe ich so eine Fehlerseite, geht das professioneller?“): Während eines
 * Deploys mit Migrationen antwortet der Server mit 503 (Wartungsseite), Livewire legte diese Seite ohne ihr Layout über
 * die offene Seite. Abfragen im Hintergrund schweigen dazu. Nach einem Klick erscheint unten ein Balken „Wir aktualisieren
 * gerade“, die Seite fragt alle paar Sekunden nach und lädt neu, sobald der Server wieder antwortet (dann läuft neuer
 * Code). Steht der Cursor in einem Feld, lädt sie nicht von selbst, sondern bietet „Neu laden“ an, damit nichts Getipptes
 * verloren geht. Andere Fehler des Servers (5xx) zeigen eine ruhige Meldung statt der Fehlerseite, höchstens eine pro Minute.
 *
 * Ganze Seite statt Daten (Simon, 25.11.2026: ein Tab, der über einen Deploy offen blieb, zeigte die To-Do-Seite im
 * Rahmen über der alten Seite): Antwortet der Server mit 200, aber ohne JSON, legte Livewire die Antwort ebenso über die
 * Seite. Abfragen laden die Seite dann einmal still neu, nach einem Klick lädt sie neu bzw. bietet „Neu laden“ an.
 */
document.addEventListener('livewire:init', () => {
    const RELOADED_AT = 'wm-session-reload'
    const WAIT_MS = 5000
    const SLOW_WAIT_MS = 30000
    const SLOW_AFTER_MS = 600000
    const ERROR_NOTICE_GAP_MS = 60000
    let waitingSince = null
    let lastErrorNotice = 0

    const onlyPolls = (request) => {
        const messages = [...(request?.messages ?? [])]

        return messages.length > 0 && messages.every((message) => [...message.actions].every((action) => action.metadata?.type === 'poll'))
    }

    const skipFilamentNotice = () => {
        const notifications = window.filamentErrorNotifications
        window.filamentErrorNotifications = null
        queueMicrotask(() => (window.filamentErrorNotifications = notifications))
    }

    /** Höchstens einmal in zehn Minuten, falls auch die neu geladene Seite so antwortet. */
    const reloadOnce = () => {
        try {
            if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT) ?? 0) < 600000) {
                return
            }

            sessionStorage.setItem(RELOADED_AT, String(Date.now()))
        } catch (error) {
            return
        }

        window.location.reload()
    }

    /** Ein Balken unten in der Mitte, für Update und Fehler derselbe. */
    const banner = ({ text, busy = false, action = null, closable = false }) => {
        let element = document.getElementById('wm-server-banner')

        if (! element) {
            element = document.createElement('div')
            element.id = 'wm-server-banner'
            element.className = 'wm-server-banner'
            element.setAttribute('role', 'status')
            element.setAttribute('aria-live', 'polite')
            document.body.append(element)
        }

        element.replaceChildren()
        element.classList.toggle('wm-server-banner-busy', busy)

        if (busy) {
            const spinner = document.createElement('span')
            spinner.className = 'wm-server-banner-spinner'
            spinner.setAttribute('aria-hidden', 'true')
            element.append(spinner)
        }

        const message = document.createElement('p')
        message.textContent = text
        element.append(message)

        if (action) {
            const button = document.createElement('button')
            button.type = 'button'
            button.className = 'wm-server-banner-action'
            button.textContent = action.label
            button.addEventListener('click', action.run)
            element.append(button)
        }

        if (closable) {
            const close = document.createElement('button')
            close.type = 'button'
            close.className = 'wm-server-banner-close'
            close.setAttribute('aria-label', 'Schließen')
            close.textContent = '×'
            close.addEventListener('click', () => element.remove())
            element.append(close)
        }
    }

    const isTyping = () => {
        const active = document.activeElement

        if (! (active instanceof HTMLElement)) {
            return false
        }

        return active.isContentEditable
            || (active.matches('input, textarea, select') && ! active.matches('[readonly], [disabled], [type=button], [type=submit], [type=checkbox], [type=radio]'))
    }

    /** Fragt die aktuelle Adresse ab (HEAD, ohne Cache): alles außer 503 heißt, der Server ist wieder da. */
    const serverIsBack = async () => {
        try {
            const response = await fetch(window.location.href, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin', redirect: 'manual' })

            return response.type === 'opaqueredirect' || response.status !== 503
        } catch (error) {
            return false
        }
    }

    const waitForServer = async () => {
        if (await serverIsBack()) {
            waitingSince = null

            if (! isTyping()) {
                window.location.reload()

                return
            }

            banner({
                text: 'Die Aktualisierung ist fertig. Bitte laden Sie die Seite neu, bevor Sie weiterarbeiten.',
                action: { label: 'Neu laden', run: () => window.location.reload() },
            })

            return
        }

        setTimeout(waitForServer, Date.now() - waitingSince > SLOW_AFTER_MS ? SLOW_WAIT_MS : WAIT_MS)
    }

    const showMaintenance = () => {
        if (waitingSince !== null) {
            return
        }

        waitingSince = Date.now()
        banner({ text: 'Wir aktualisieren gerade. Die Seite lädt gleich von selbst neu.', busy: true })
        setTimeout(waitForServer, WAIT_MS)
    }

    const showServerError = () => {
        if (waitingSince !== null || Date.now() - lastErrorNotice < ERROR_NOTICE_GAP_MS) {
            return
        }

        lastErrorNotice = Date.now()
        const title = 'Das hat nicht geklappt'
        const body = 'Bitte versuchen Sie es gleich noch einmal. Hält der Fehler an, melden Sie sich bitte bei uns.'

        if (typeof window.FilamentNotification === 'function') {
            new window.FilamentNotification().title(title).body(body).danger().send()

            return
        }

        banner({ text: `${title}. ${body}`, closable: true })
    }

    /** Antwort ohne Daten nach einem Klick: neu laden, außer jemand tippt gerade. */
    const showOutdatedPage = () => {
        if (! isTyping()) {
            window.location.reload()

            return
        }

        banner({
            text: 'Die Seite ist nicht mehr aktuell. Bitte laden Sie sie neu, bevor Sie weiterarbeiten.',
            action: { label: 'Neu laden', run: () => window.location.reload() },
        })
    }

    Livewire.interceptRequest(({ request, onFailure, onError }) => {
        onFailure(() => {
            if (onlyPolls(request) || waitingSince !== null) {
                skipFilamentNotice()
            }
        })

        onError(({ response, preventDefault }) => {
            const status = response?.status ?? 0

            if (status >= 400 && status < 500 && onlyPolls(request)) {
                preventDefault()
                skipFilamentNotice()
                reloadOnce()

                return
            }

            if (status === 503) {
                preventDefault()
                skipFilamentNotice()

                if (! onlyPolls(request)) {
                    showMaintenance()
                }

                return
            }

            if (status >= 500) {
                preventDefault()
                skipFilamentNotice()
                showServerError()

                return
            }

            if (response?.ok) {
                preventDefault()
                skipFilamentNotice()

                if (onlyPolls(request)) {
                    reloadOnce()

                    return
                }

                showOutdatedPage()
            }
        })
    })
}, { capture: true })

/*
 * Kopfzeilen der Tabellen bleiben beim Scrollen stehen (Simon, 3.11.2026: „alle horizontalen th sticky, damit sie
 * mitscrollen“; Verschieben per Skript hinkte beim Scrollen ein Bild hinterher). Echtes position: sticky (wm-ui.css),
 * das Skript stellt nur die Rahmen ein: Passt die Tabelle in die Breite, werden ihre Rahmen mit overflow hidden/auto zu
 * clip (sieht gleich aus, hält sticky aber nicht fest), die Kopfzeile klebt unter der Kopfleiste. Ist sie breiter, wird
 * ihr scrollbarer Rahmen höchstens so hoch wie das Fenster und die Kopfzeile klebt darin oben. Nicht in Fenstern.
 */
;(() => {
    const CLIP = 'wm-sticky-clip'
    const BOX = 'wm-sticky-box'
    const PAGE_HEAD = 'wm-sticky-page'
    const BOX_HEAD = 'wm-sticky-box-head'
    let frame = null

    // Eigene Tabellen haben keinen Hintergrund im Kopf, darunter liefen die Zeilen sichtbar durch (Simon, 9.11.2026,
    // Nutzung): Die Kopfzeile bekommt die Hintergründe ihrer Rahmen übereinander, bis einer deckt (weiße Karte,
    // getönter Kasten, dunkles Design).
    const alphaOf = (color) => {
        if (color === 'transparent') {
            return 0
        }

        const slash = color.match(/\/\s*([\d.]+)(%?)\s*\)$/)

        if (slash) {
            return parseFloat(slash[1]) / (slash[2] ? 100 : 1)
        }

        const parts = color.match(/^rgba\(([^)]*)\)$/)?.[1].split(',')

        return parts?.length === 4 ? parseFloat(parts[3]) : 1
    }

    const paint = (head) => {
        const layers = []

        for (let element = head; element; element = element.parentElement) {
            const color = getComputedStyle(element).backgroundColor
            const alpha = alphaOf(color)

            if (alpha > 0) {
                layers.push(color)
            }

            if (alpha >= 1) {
                break
            }
        }

        const base = layers.length && alphaOf(layers.at(-1)) >= 1 ? layers.pop() : null
        head.style.setProperty('--wm-thead-layers', layers.length ? layers.map((color) => `linear-gradient(${color}, ${color})`).join(', ') : 'none')

        if (base) {
            head.style.setProperty('--wm-thead-bg', base)
        } else {
            head.style.removeProperty('--wm-thead-bg')
        }
    }

    const overflows = (element) => {
        const style = getComputedStyle(element)

        return [style.overflowX, style.overflowY].some((value) => ['hidden', 'auto', 'scroll'].includes(value))
    }

    const update = () => {
        frame = null
        const bar = document.querySelector('.fi-topbar-ctn')
        const top = bar && ['sticky', 'fixed'].includes(getComputedStyle(bar).position) ? bar.offsetHeight : 0
        document.documentElement.style.setProperty('--wm-thead-top', `${top}px`)

        // Ohne seinen Rahmen vergisst der Browser die Scroll-Position, deshalb merken und unten zurücksetzen (Simon,
        // 6.11.2026: jede Aktualisierung der Seite, etwa die Telefon-Box alle 3 Sekunden, warf die Liste nach oben).
        const positions = new Map()

        for (const element of document.querySelectorAll(`.${BOX}`)) {
            positions.set(element, [element.scrollTop, element.scrollLeft])
        }

        for (const element of document.querySelectorAll(`.${CLIP}, .${BOX}`)) {
            element.classList.remove(CLIP, BOX)
        }

        for (const head of document.querySelectorAll('.fi-main table > thead')) {
            head.classList.remove(PAGE_HEAD, BOX_HEAD)
            head.style.removeProperty('--wm-thead-layers')
            head.style.removeProperty('--wm-thead-bg')

            // Unsichtbare Kopfzeilen (nur für Screenreader, position absolute) bleiben, wie sie sind.
            if (head.closest('.fi-modal') || head.offsetHeight === 0 || getComputedStyle(head).position === 'absolute') {
                continue
            }

            paint(head)

            const table = head.parentElement
            const frames = []

            for (let element = table.parentElement; element && element !== document.documentElement; element = element.parentElement) {
                if (overflows(element)) {
                    frames.push(element)
                }
            }

            const scroller = frames.find((element) => ['auto', 'scroll'].includes(getComputedStyle(element).overflowX))

            if (scroller && table.offsetWidth > scroller.clientWidth + 1) {
                scroller.classList.add(BOX)
                head.classList.add(BOX_HEAD)
            } else {
                frames.forEach((element) => element.classList.add(CLIP))
                head.classList.add(PAGE_HEAD)
            }
        }

        for (const [element, [top, left]] of positions) {
            if (element.classList.contains(BOX)) {
                element.scrollTop = top
                element.scrollLeft = left
            }
        }
    }

    const schedule = () => {
        frame ??= requestAnimationFrame(update)
    }

    window.addEventListener('resize', schedule)
    document.addEventListener('livewire:navigated', schedule)
    document.addEventListener('DOMContentLoaded', schedule)
    document.addEventListener('livewire:init', () => {
        Livewire.hook('morph.updated', schedule)
        Livewire.hook('morph.added', schedule)
    })
})()

/*
 * Auswahlfelder ohne die Liste des Browsers (Simon, 8.11.2026: „einheitlich, aber nicht auf die Browser-Liste, mach es
 * schön“): Jedes einfache <select class="fi-select-input"> in einem Eingabefeld von Filament (Tabellenfilter, „pro Seite“,
 * Formulare, eigene Seiten) öffnet stattdessen ein Menü im Stil von Filament, am Rechner und am Handy. Das <select> bleibt
 * der Wert (Livewire, Alpine, Formulare lesen es wie bisher), das Menü setzt ihn und meldet input und change. Ab neun
 * Einträgen sucht Tippen in der Liste, mit `data-wm-search` am <select> immer (Simon, 8.11.2026: Tags der Mediendatenbank). Der Fokus bleibt immer im Feld, damit Fenster mit Fokusfalle nichts merken; das
 * Menü hängt an <body>. Felder mit Suche (Filaments eigene Auswahl) bleiben, wie sie sind.
 */
;(() => {
    const FIELD = '.fi-input-wrp-content-ctn > select.fi-select-input:not([multiple])'
    const SEARCH_FROM = 9
    const CHECK = '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z" clip-rule="evenodd"/></svg>'
    const coarse = window.matchMedia('(pointer: coarse)')
    let open = null

    document.documentElement.classList.add('wm-selects')

    const fold = (text) => text.toLocaleLowerCase('de').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')

    const fieldOf = (target) => {
        const wrapper = target.closest?.('.fi-input-wrp')

        if (! wrapper || target.closest('button, a, input, textarea, [contenteditable]')) {
            return null
        }

        const fields = wrapper.querySelectorAll(FIELD)

        return fields.length === 1 && ! fields[0].disabled ? fields[0] : null
    }

    const close = (refocus = false) => {
        if (! open) {
            return
        }

        const { select, panel } = open
        open = null
        panel.remove()
        select.removeAttribute('aria-expanded')

        if (refocus && ! coarse.matches) {
            select.focus({ preventScroll: true })
        }
    }

    const place = () => {
        if (! open) {
            return
        }

        const { select, panel } = open
        const wrapper = select.closest('.fi-input-wrp')

        if (! wrapper?.isConnected) {
            close()

            return
        }

        const box = wrapper.getBoundingClientRect()
        const gap = 4
        const margin = 8
        const width = Math.min(Math.max(box.width, 192), window.innerWidth - 2 * margin)
        const below = window.innerHeight - box.bottom - gap - margin
        const above = box.top - gap - margin
        const up = below < 200 && above > below

        panel.style.width = `${width}px`
        panel.style.left = `${Math.max(margin, Math.min(box.left, window.innerWidth - width - margin))}px`
        panel.style.maxHeight = `${Math.min(320, up ? above : below)}px`
        panel.style.top = up ? '' : `${box.bottom + gap}px`
        panel.style.bottom = up ? `${window.innerHeight - box.top + gap}px` : ''
    }

    const highlight = (index) => {
        open.active = index

        open.items.forEach(({ item }, position) => item.classList.toggle('wm-active', position === index))
        open.items[index]?.item.scrollIntoView({ block: 'nearest' })
    }

    const render = () => {
        const { select, list, search, query } = open
        const words = fold(query).split(/\s+/).filter(Boolean)
        let group = null
        list.replaceChildren()
        open.items = []

        for (const option of select.options) {
            if (option.hidden) {
                continue
            }

            const label = option.textContent.trim()

            if (words.length > 0 && ! words.every((word) => fold(label).includes(word))) {
                continue
            }

            const optgroup = option.parentElement.tagName === 'OPTGROUP' ? option.parentElement.label : null

            if (optgroup !== group && optgroup) {
                const heading = document.createElement('div')
                heading.className = 'wm-select-group'
                heading.textContent = optgroup
                list.append(heading)
            }

            group = optgroup
            const item = document.createElement('div')
            item.className = 'wm-select-option'
            item.setAttribute('role', 'option')
            item.setAttribute('aria-selected', String(option.selected))
            item.classList.toggle('wm-selected', option.selected)
            item.classList.toggle('wm-disabled', option.disabled)
            item.innerHTML = `${CHECK}<span></span>`
            item.lastChild.textContent = label || ' '
            item.dataset.index = String(open.items.length)
            list.append(item)
            open.items.push({ option, item })
        }

        if (open.items.length === 0) {
            const empty = document.createElement('div')
            empty.className = 'wm-select-empty'
            empty.textContent = 'Keine Treffer'
            list.append(empty)
        }

        if (search) {
            search.textContent = query
            search.classList.toggle('wm-select-search-empty', query === '')
        }

        const selected = open.items.findIndex(({ option }) => option.selected)
        highlight(words.length > 0 ? open.items.findIndex(({ option }) => ! option.disabled) : selected)
    }

    const move = (by) => {
        const count = open.items.length

        for (let step = 1; step <= count; step++) {
            const index = ((open.active < 0 ? (by > 0 ? -1 : 0) : open.active) + by * step + count) % count

            if (! open.items[index].option.disabled) {
                highlight(index)

                return
            }
        }
    }

    const choose = (index) => {
        const entry = open?.items[index]

        if (! entry || entry.option.disabled) {
            return
        }

        const { select } = open
        const changed = select.value !== entry.option.value
        close(true)

        if (changed) {
            select.value = entry.option.value
            select.dispatchEvent(new Event('input', { bubbles: true }))
            select.dispatchEvent(new Event('change', { bubbles: true }))
        }
    }

    const show = (select) => {
        if (open?.select === select) {
            close(true)

            return
        }

        close()

        const panel = document.createElement('div')
        panel.className = 'wm-select-panel'
        panel.innerHTML = '<div class="wm-select-list" role="listbox"></div>'
        const list = panel.firstChild
        const label = select.getAttribute('aria-label') ?? select.labels?.[0]?.textContent.trim()

        if (label) {
            list.setAttribute('aria-label', label)
        }

        let search = null

        if ((select.options.length >= SEARCH_FROM || select.hasAttribute('data-wm-search')) && ! coarse.matches) {
            search = document.createElement('div')
            search.className = 'wm-select-search wm-select-search-empty'
            search.dataset.placeholder = 'Tippen zum Suchen'
            panel.prepend(search)
        }

        // Ein Klick ins Menü nimmt dem Feld nie den Fokus.
        panel.addEventListener('mousedown', (event) => event.preventDefault())
        panel.addEventListener('click', (event) => {
            const item = event.target.closest('.wm-select-option')

            if (item) {
                choose(Number(item.dataset.index))
            }
        })
        panel.addEventListener('mousemove', (event) => {
            const item = event.target.closest('.wm-select-option')

            if (item && open && Number(item.dataset.index) !== open.active && ! item.classList.contains('wm-disabled')) {
                highlight(Number(item.dataset.index))
            }
        })

        document.body.append(panel)
        open = { select, panel, list, search, query: '', items: [], active: -1 }
        select.setAttribute('aria-expanded', 'true')

        if (! coarse.matches) {
            select.focus({ preventScroll: true })
        }

        place()
        render()
    }

    document.addEventListener('click', (event) => {
        if (open && ! open.panel.contains(event.target) && ! open.select.closest('.fi-input-wrp')?.contains(event.target)) {
            close()
        }

        const select = fieldOf(event.target)

        if (select) {
            // Liegt das Feld in einem <label>, schickt der Browser danach einen zweiten Klick ans <select>, der das Menü
            // gleich wieder schließen würde (Simon, 9.11.2026: Sicherungen).
            if (event.target !== select && event.target.closest('label')?.control === select) {
                event.preventDefault()
            }

            show(select)
        }
    })

    // Ein Klick auf die Beschriftung des Feldes (label for) fokussiert das <select>; am Handy öffnete das die Liste.
    document.addEventListener('focusin', (event) => {
        if (coarse.matches && event.target.matches?.(FIELD)) {
            event.target.blur()
        }
    })

    document.addEventListener('keydown', (event) => {
        if (! open) {
            if (event.target.matches?.(FIELD) && (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key) || (event.altKey && event.key === 'ArrowDown'))) {
                event.preventDefault()
                show(event.target)
            }

            return
        }

        const key = event.key

        if (key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            close(true)
        } else if (key === 'Tab') {
            close()
        } else if (key === 'ArrowDown' || key === 'ArrowUp') {
            event.preventDefault()
            move(key === 'ArrowDown' ? 1 : -1)
        } else if (key === 'Home' || key === 'End') {
            event.preventDefault()
            highlight(key === 'Home' ? 0 : open.items.length - 1)
        } else if (key === 'Enter' || (key === ' ' && ! open.search)) {
            event.preventDefault()
            choose(open.active)
        } else if (open.search && key === 'Backspace') {
            event.preventDefault()
            open.query = open.query.slice(0, -1)
            render()
        } else if (key.length === 1 && ! event.ctrlKey && ! event.metaKey && ! event.altKey) {
            event.preventDefault()

            if (open.search) {
                open.query += key
                render()
            } else {
                // Ohne Suche springt ein Buchstabe zum nächsten Eintrag, der so anfängt.
                const start = open.active + 1
                const found = [...open.items.slice(start), ...open.items.slice(0, start)]
                    .find(({ option }) => ! option.disabled && fold(option.textContent.trim()).startsWith(fold(key)))

                if (found) {
                    highlight(open.items.indexOf(found))
                }
            }
        }
    }, true)

    window.addEventListener('resize', () => close())
    document.addEventListener('scroll', (event) => {
        if (open && ! open.panel.contains(event.target)) {
            place()
        }
    }, true)
    document.addEventListener('livewire:navigating', () => close())
    document.addEventListener('livewire:init', () => {
        Livewire.hook('morph.updated', () => requestAnimationFrame(place))
    })
})()

/*
 * Menü beim Tippen in Textfeldern im Stil der Auswahlfelder (wm-select-*), gefiltert nach dem Getippten. Pfeile wählen,
 * Enter, Tab oder ein Klick setzen ein, Esc schließt. Der Fokus bleibt im Feld, Livewire bekommt den Text über input.
 * Ohne Treffer bleibt das Menü zu. Was der Text bedeutet, entscheidet der Server.
 *
 * - „@“ erwähnt jemanden aus dem Team (Simon, 25.11.2026: Notizen in Anfragen und Projekten): ein <textarea> mit
 *   `data-wm-mentions='[{"label":"Tanja Wurster","insert":"Tanja"}]'`, nur am Wortanfang, setzt „@Tanja “; Adressen
 *   (name@domain) öffnen es nie.
 * - „{“ setzt einen Platzhalter (Simon, 25.11.2026: statt „Platzhalter: …“ unter Betreff und Text): ein <input> oder
 *   <textarea> mit `data-wm-placeholders='[{"label":"Firma","insert":"{firma}"}]'`, überall im Text, setzt „{firma}“;
 *   rechts im Menü steht der Platzhalter selbst.
 */
;(() => {
    const fold = (text) => text.toLocaleLowerCase('de').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')
    const words = (text) => fold(text).split(/[^\p{L}\p{N}_]+/u).filter(Boolean)

    const KINDS = [
        {
            field: 'textarea[data-wm-mentions]',
            data: 'wmMentions',
            label: 'Erwähnen',
            panel: 'wm-mention-panel',
            limit: 8,
            width: 260,
            trigger: /(?:^|[\s(„“"'])@([\p{L}\p{M}.\-]{0,30})$/u,
            text: (item) => `@${item.insert} `,
            matches: (item, query) => words(item.label).some((word) => word.startsWith(query)) || fold(item.insert).startsWith(query),
        },
        {
            field: 'input[data-wm-placeholders], textarea[data-wm-placeholders]',
            data: 'wmPlaceholders',
            label: 'Platzhalter',
            panel: 'wm-placeholder-panel',
            limit: 30,
            width: 320,
            detail: true,
            trigger: /\{([\p{L}\p{M}\p{N}_]{0,30})$/u,
            text: (item) => item.insert,
            matches: (item, query) => words(item.label).some((word) => word.startsWith(query)) || fold(item.insert).replace(/[{}]/g, '').startsWith(query),
        },
    ]
    const FIELDS = KINDS.map((kind) => kind.field).join(', ')
    let open = null

    const entries = (field, kind) => {
        try {
            const list = JSON.parse(field.dataset[kind.data] ?? '[]')

            return Array.isArray(list) ? list.filter((item) => item?.label && item?.insert) : []
        } catch {
            return []
        }
    }

    // Das Menü, das zum Text vor dem Cursor passt: Art, Anfang des Auslösers und bisher Getipptes, sonst null.
    const typed = (field) => {
        if (field.selectionStart !== field.selectionEnd) {
            return null
        }

        const before = field.value.slice(0, field.selectionStart)

        for (const kind of KINDS) {
            const match = field.matches(kind.field) ? before.match(kind.trigger) : null

            if (match) {
                return { kind, query: match[1], start: field.selectionStart - match[1].length - 1 }
            }
        }

        return null
    }

    // Lage des Cursors im Fenster über ein unsichtbares Abbild des Feldes (einzeilige Felder ohne Umbruch).
    const caret = (field, index) => {
        const style = window.getComputedStyle(field)
        const mirror = document.createElement('div')

        for (const property of ['boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight', 'textTransform', 'wordSpacing', 'tabSize']) {
            mirror.style[property] = style[property]
        }

        const single = field.tagName === 'INPUT'
        Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', whiteSpace: single ? 'pre' : 'pre-wrap', overflowWrap: single ? 'normal' : 'break-word', borderStyle: 'solid' })
        mirror.textContent = field.value.slice(0, index)
        const marker = document.createElement('span')
        marker.textContent = '​'
        mirror.append(marker)
        document.body.append(mirror)

        const box = field.getBoundingClientRect()
        const height = marker.offsetHeight || parseFloat(style.lineHeight) || 20
        const position = {
            left: box.left + marker.offsetLeft - field.scrollLeft,
            top: single ? box.top + (box.height - height) / 2 : box.top + marker.offsetTop - field.scrollTop,
            height,
        }

        mirror.remove()

        return position
    }

    const close = () => {
        open?.panel.remove()
        open?.field.removeAttribute('aria-expanded')
        open = null
    }

    const place = () => {
        if (! open) {
            return
        }

        if (! open.field.isConnected) {
            close()

            return
        }

        const { field, panel, start, kind } = open
        const margin = 8
        const gap = 4
        const width = Math.min(kind.width, window.innerWidth - 2 * margin)
        const spot = caret(field, start)
        const below = window.innerHeight - (spot.top + spot.height) - gap - margin
        const up = below < 160 && spot.top > below

        panel.style.width = `${width}px`
        panel.style.left = `${Math.max(margin, Math.min(spot.left, window.innerWidth - width - margin))}px`
        panel.style.maxHeight = `${Math.min(280, up ? spot.top - gap - margin : below)}px`
        panel.style.top = up ? '' : `${spot.top + spot.height + gap}px`
        panel.style.bottom = up ? `${window.innerHeight - spot.top + gap}px` : ''
    }

    const highlight = (index) => {
        open.active = index
        open.items.forEach((item, position) => item.classList.toggle('wm-active', position === index))
        open.items[index]?.scrollIntoView({ block: 'nearest' })
    }

    const choose = (index) => {
        const entry = open?.matches[index]

        if (! entry) {
            return
        }

        const { field, start, kind } = open
        const end = field.selectionStart
        const text = kind.text(entry)
        close()

        field.value = field.value.slice(0, start) + text + field.value.slice(end)
        field.setSelectionRange(start + text.length, start + text.length)
        field.dispatchEvent(new Event('input', { bubbles: true }))
        field.focus({ preventScroll: true })
    }

    const panelFor = (field, kind) => {
        const panel = document.createElement('div')
        panel.className = `wm-select-panel ${kind.panel}`
        panel.innerHTML = '<div class="wm-select-list" role="listbox"></div>'
        panel.firstChild.setAttribute('aria-label', kind.label)
        panel.addEventListener('mousedown', (event) => event.preventDefault())
        panel.addEventListener('click', (event) => {
            const item = event.target.closest('.wm-select-option')

            if (item) {
                choose(Number(item.dataset.index))
            }
        })
        panel.addEventListener('mousemove', (event) => {
            const item = event.target.closest('.wm-select-option')

            if (item && open && Number(item.dataset.index) !== open.active) {
                highlight(Number(item.dataset.index))
            }
        })
        document.body.append(panel)
        field.setAttribute('aria-expanded', 'true')

        return { field, kind, panel, list: panel.firstChild }
    }

    const update = (field) => {
        const found = typed(field)
        const query = found ? fold(found.query) : ''
        const matches = found ? entries(field, found.kind).filter((entry) => found.kind.matches(entry, query)).slice(0, found.kind.limit) : []

        if (matches.length === 0) {
            close()

            return
        }

        if (open?.field !== field || open?.kind !== found.kind) {
            close()
            open = panelFor(field, found.kind)
        }

        open.start = found.start
        open.matches = matches
        open.items = matches.map((entry, index) => {
            const item = document.createElement('div')
            item.className = 'wm-select-option'
            item.setAttribute('role', 'option')
            item.dataset.index = String(index)
            item.append(document.createElement('span'))
            item.firstChild.textContent = entry.label

            if (found.kind.detail) {
                const detail = document.createElement('code')
                detail.className = 'wm-select-detail'
                detail.textContent = entry.insert
                item.append(detail)
            }

            return item
        })
        open.list.replaceChildren(...open.items)
        highlight(0)
        place()
    }

    document.addEventListener('input', (event) => {
        if (event.target.matches?.(FIELDS) && ! event.isComposing) {
            update(event.target)
        }
    })

    document.addEventListener('keydown', (event) => {
        if (! open || event.target !== open.field || event.isComposing) {
            return
        }

        const key = event.key

        if (key === 'ArrowDown' || key === 'ArrowUp') {
            event.preventDefault()
            highlight((open.active + (key === 'ArrowDown' ? 1 : -1) + open.items.length) % open.items.length)
        } else if ((key === 'Enter' && ! event.shiftKey && ! event.ctrlKey && ! event.metaKey) || key === 'Tab') {
            event.preventDefault()
            event.stopPropagation()
            choose(open.active)
        } else if (key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            close()
        } else if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End') {
            requestAnimationFrame(() => open && update(open.field))
        }
    }, true)

    document.addEventListener('focusout', (event) => {
        if (open && event.target === open.field) {
            close()
        }
    })
    document.addEventListener('click', (event) => {
        if (open && ! open.panel.contains(event.target) && event.target !== open.field) {
            close()
        }
    })
    window.addEventListener('resize', () => close())
    document.addEventListener('scroll', (event) => {
        if (open && ! open.panel.contains(event.target)) {
            place()
        }
    }, true)
    document.addEventListener('livewire:navigating', () => close())
})()
