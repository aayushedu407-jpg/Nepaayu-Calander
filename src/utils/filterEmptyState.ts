import type { HolidayCategory } from '../types/calendar';
import { BS_MONTHS, formatDigit } from './bsCalendar';

export interface ActiveFilterChip {
  key: string;
  label: string;
}

export interface BroadenSuggestion {
  id: 'clear-search' | 'all-months' | 'all-categories' | 'all-birthdays' | 'reset-all';
  label: string;
}

export interface FilterEmptyStateSummary {
  title: string;
  description: string;
  activeChips: ActiveFilterChip[];
  suggestions: BroadenSuggestion[];
}

export function buildHolidayFilterEmptyState(params: {
  year: number;
  selectedMonth: number;
  categoryFilter: 'All' | HolidayCategory;
  searchQuery: string;
  digitScript?: 'en' | 'ne';
}): FilterEmptyStateSummary {
  const { year, selectedMonth, categoryFilter, searchQuery, digitScript = 'en' } = params;
  const trimmedSearch = searchQuery.trim();
  const activeChips: ActiveFilterChip[] = [];
  const suggestions: BroadenSuggestion[] = [];

  if (trimmedSearch) {
    activeChips.push({ key: 'search', label: `Search: "${trimmedSearch}"` });
    suggestions.push({ id: 'clear-search', label: 'Clear search text' });
  }
  if (selectedMonth > 0) {
    const monthName = BS_MONTHS.find((m) => m.index === selectedMonth)?.en ?? `Month ${selectedMonth}`;
    activeChips.push({ key: 'month', label: `Month: ${monthName}` });
    suggestions.push({ id: 'all-months', label: `Show all months in ${formatDigit(year, digitScript)} BS` });
  }
  if (categoryFilter !== 'All') {
    activeChips.push({ key: 'category', label: `Category: ${categoryFilter}` });
    suggestions.push({ id: 'all-categories', label: 'Include all holiday categories' });
  }

  return {
    title: `No festivals or holidays match in ${formatDigit(year, digitScript)} BS`,
    description:
      activeChips.length > 0
        ? 'Your current filters narrowed results to 0 entries. Broaden one criterion or reset filters to see the full year.'
        : `No holiday entries are available for ${formatDigit(year, digitScript)} BS.`,
    activeChips,
    suggestions,
  };
}

export function buildBirthdayFilterEmptyState(params: {
  filter: 'all' | 'today' | 'next30' | 'thisMonth' | 'upcoming' | 'linked' | 'unlinked';
  searchQuery: string;
  totalCount: number;
}): FilterEmptyStateSummary {
  const { filter, searchQuery, totalCount } = params;
  const trimmedSearch = searchQuery.trim();
  const activeChips: ActiveFilterChip[] = [];
  const suggestions: BroadenSuggestion[] = [];

  if (trimmedSearch) {
    activeChips.push({ key: 'search', label: `Search: "${trimmedSearch}"` });
    suggestions.push({ id: 'clear-search', label: 'Clear search text' });
  }

  if (filter !== 'all') {
    const filterLabel =
      filter === 'today'
        ? 'Today'
        : filter === 'next30' || filter === 'upcoming'
          ? 'Next 30 days'
          : filter === 'thisMonth'
            ? 'This BS month'
            : filter === 'linked'
              ? 'Synced with Google'
              : 'Local Only';
    activeChips.push({ key: 'filter', label: `View: ${filterLabel}` });
    suggestions.push({ id: 'all-birthdays', label: `Show all ${totalCount} birthdays` });
  }

  return {
    title: totalCount === 0 ? 'No BS birthdays saved yet' : 'No birthdays match your active filters',
    description:
      totalCount === 0
        ? 'Add a Bikram Sambat birthday manually or import from Google Contacts.'
        : 'Try widening the date range or clearing the search filter to see all saved birthdays.',
    activeChips,
    suggestions,
  };
}
