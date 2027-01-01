import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CompanyGroup from './components/CompanyGroup.jsx';
import { parseCsv } from './csv.js';
import {
  buildUrlSearch,
  groupResults,
  readParamsFromUrl,
  sliceWholeGroups,
} from './format.js';
import { MAX_QUERY_LENGTH, groupKey, searchCompanies } from './search/index.js';

const PAGE_STEP = 20;

const EXAMPLES = [
  { label: 'Name', value: 'Manthan Logistics', hint: 'Shared name & India variant' },
  { label: 'Old name', value: 'Everline Foods', hint: 'Renamed company' },
  { label: 'Company number', value: 'U63241UP2023PTC100000', hint: 'Exact record lookup' },
];

function wrapAllCompanies(companies) {
  return companies
    .map((company) => ({
      company,
      matchedBy: null,
      matchType: null,
      score: 0,
      groupKey: groupKey(company),
    }))
    .sort((a, b) => {
      const nameDiff = (a.company.name || '').localeCompare(b.company.name || '');
      if (nameDiff !== 0) return nameDiff;
      return (a.company.company_number || '').localeCompare(b.company.company_number || '');
    });
}

function pluralize(count, singular, plural) {
  return count === 1 ? singular : plural;
}

export default function App() {
  const initialParams = useMemo(() => readParamsFromUrl(window.location.search), []);

  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [query, setQuery] = useState(initialParams.q);
  const [stateFilter, setStateFilter] = useState(initialParams.state);
  const [statusFilter, setStatusFilter] = useState(initialParams.status);
  const [minVisibleRows, setMinVisibleRows] = useState(PAGE_STEP);

  const searchInputRef = useRef(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const response = await fetch('/companies.csv');
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      const text = await response.text();
      const rows = parseCsv(text);
      if (rows.length === 0) {
        throw new Error('The company records file appears to be empty.');
      }
      setCompanies(rows);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load company records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sync back/forward navigation from URL.
  useEffect(() => {
    function handlePopState() {
      const next = readParamsFromUrl(window.location.search);
      setQuery(next.q);
      setStateFilter(next.state);
      setStatusFilter(next.status);
      setMinVisibleRows(PAGE_STEP);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  function updateUrl(nextState, mode) {
    const nextSearch = buildUrlSearch(nextState);
    const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl === currentUrl) return;

    if (mode === 'push') {
      window.history.pushState(null, '', nextUrl);
    } else {
      window.history.replaceState(null, '', nextUrl);
    }
  }

  function handleQueryChange(event) {
    const value = event.target.value;
    setQuery(value);
    setMinVisibleRows(PAGE_STEP);
    updateUrl({ q: value, state: stateFilter, status: statusFilter }, 'replace');
  }

  function handleClearQuery() {
    setQuery('');
    setMinVisibleRows(PAGE_STEP);
    updateUrl({ q: '', state: stateFilter, status: statusFilter }, 'push');
    if (searchInputRef.current) searchInputRef.current.focus();
  }

  function handleExampleClick(value) {
    setQuery(value);
    setStateFilter('');
    setStatusFilter('');
    setMinVisibleRows(PAGE_STEP);
    updateUrl({ q: value, state: '', status: '' }, 'push');
  }

  function handleStateChange(event) {
    const value = event.target.value;
    setStateFilter(value);
    setMinVisibleRows(PAGE_STEP);
    updateUrl({ q: query, state: value, status: statusFilter }, 'push');
  }

  function handleStatusChange(event) {
    const value = event.target.value;
    setStatusFilter(value);
    setMinVisibleRows(PAGE_STEP);
    updateUrl({ q: query, state: stateFilter, status: value }, 'push');
  }

  function handleClearFilters() {
    setStateFilter('');
    setStatusFilter('');
    setMinVisibleRows(PAGE_STEP);
    updateUrl({ q: query, state: '', status: '' }, 'push');
  }

  const allStates = useMemo(() => {
    const set = new Set();
    for (const c of companies) {
      if (c.state) set.add(c.state);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [companies]);

  const allStatuses = useMemo(() => {
    const set = new Set();
    for (const c of companies) {
      if (c.status) set.add(c.status);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [companies]);

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;
  const hasFilters = Boolean(stateFilter || statusFilter);

  const wrappedAll = useMemo(() => wrapAllCompanies(companies), [companies]);

  const unfilteredResults = useMemo(() => {
    if (!hasQuery) return wrappedAll;
    return searchCompanies(companies, query);
  }, [companies, hasQuery, query, wrappedAll]);

  const stateCounts = useMemo(() => {
    const counts = new Map();
    for (const item of unfilteredResults) {
      if (statusFilter && item.company.status !== statusFilter) continue;
      const st = item.company.state;
      counts.set(st, (counts.get(st) || 0) + 1);
    }
    return counts;
  }, [unfilteredResults, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts = new Map();
    for (const item of unfilteredResults) {
      if (stateFilter && item.company.state !== stateFilter) continue;
      const st = item.company.status;
      counts.set(st, (counts.get(st) || 0) + 1);
    }
    return counts;
  }, [unfilteredResults, stateFilter]);

  const filteredResults = useMemo(() => {
    return unfilteredResults.filter((item) => {
      if (stateFilter && item.company.state !== stateFilter) return false;
      if (statusFilter && item.company.status !== statusFilter) return false;
      return true;
    });
  }, [unfilteredResults, stateFilter, statusFilter]);

  const groupBaseline = hasQuery ? unfilteredResults : wrappedAll;
  const groups = useMemo(
    () => groupResults(groupBaseline, filteredResults),
    [groupBaseline, filteredResults]
  );

  const { visibleGroups, visibleCount } = useMemo(
    () => sliceWholeGroups(groups, minVisibleRows),
    [groups, minVisibleRows]
  );

  const remainingCount = filteredResults.length - visibleCount;

  function handleShowMore() {
    setMinVisibleRows(visibleCount + PAGE_STEP);
  }

  return (
    <div className="page">
      <header className="site-header">
        <div className="container">
          <div className="brand-row">
            <span className="brand-mark" aria-hidden="true">FS</span>
            <div>
              <h1 className="site-title">FileSure Company Search</h1>
              <p className="site-subtitle">Official Indian company records directory</p>
            </div>
          </div>
        </div>
      </header>

      <main className="container main-content">
        <form
          className="search-panel"
          role="search"
          onSubmit={(e) => e.preventDefault()}
        >
          <div className="search-field">
            <label htmlFor="company-search" className="field-label">
              Search by company name, previous name, or company number
            </label>
            <div className="search-input-wrap">
              <input
                ref={searchInputRef}
                id="company-search"
                type="text"
                className="search-input"
                value={query}
                onChange={handleQueryChange}
                maxLength={MAX_QUERY_LENGTH}
                placeholder="e.g. Manthan Logistics, Everline Foods, or U63241UP2023PTC100000"
                autoComplete="off"
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className="clear-query-btn"
                  onClick={handleClearQuery}
                >
                  Clear
                </button>
              )}
            </div>
            <p className="search-hint">Spelling mistakes are okay.</p>
          </div>

          <div className="filters-row">
            <div className="filter-field">
              <label htmlFor="state-filter" className="filter-label">
                State
              </label>
              <select
                id="state-filter"
                className="filter-select"
                value={stateFilter}
                onChange={handleStateChange}
                disabled={loading || Boolean(loadError)}
              >
                <option value="">All states</option>
                {allStates.map((st) => (
                  <option key={st} value={st}>
                    {st} ({stateCounts.get(st) || 0})
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="status-filter" className="filter-label">
                Status
              </label>
              <select
                id="status-filter"
                className="filter-select"
                value={statusFilter}
                onChange={handleStatusChange}
                disabled={loading || Boolean(loadError)}
              >
                <option value="">All statuses</option>
                {allStatuses.map((st) => (
                  <option key={st} value={st}>
                    {st} ({statusCounts.get(st) || 0})
                  </option>
                ))}
              </select>
            </div>

            {hasFilters && (
              <button
                type="button"
                className="clear-filters-btn"
                onClick={handleClearFilters}
              >
                Clear filters
              </button>
            )}
          </div>
        </form>

        <div className="results-area" aria-live="polite">
          {loading && (
            <div className="state-box">
              <p className="state-title">Loading company records…</p>
              <p className="state-text">Fetching companies.csv from the directory.</p>
            </div>
          )}

          {!loading && loadError && (
            <div className="state-box state-error" role="alert">
              <p className="state-title">Could not load company records</p>
              <p className="state-text">{loadError}</p>
              <button type="button" className="action-btn" onClick={loadData}>
                Retry
              </button>
            </div>
          )}

          {!loading && !loadError && !hasQuery && !hasFilters && (
            <div className="state-box examples-box">
              <p className="state-title">Try an example search</p>
              <p className="state-text">
                Type a company name, previous name, or company number — or choose a State or
                Status above to browse all {companies.length} records.
              </p>
              <div className="examples-list">
                {EXAMPLES.map((example) => (
                  <button
                    key={example.value}
                    type="button"
                    className="example-btn"
                    onClick={() => handleExampleClick(example.value)}
                  >
                    <span className="example-label">{example.label}</span>
                    <span className="example-value">{example.value}</span>
                    <span className="example-hint">{example.hint}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!loading && !loadError && hasQuery && unfilteredResults.length === 0 && (
            <div className="state-box">
              <p className="state-title">No companies found for “{trimmedQuery}”</p>
              <p className="state-text">What to try next:</p>
              <ul className="tips-list">
                <li>Check the spelling or enter fewer words (for example, just “logistics”).</li>
                <li>Leave out “Pvt”, “Private”, “Ltd”, or “Limited”.</li>
                <li>Search by the company’s previous name or its 21-character company number.</li>
              </ul>
              <button type="button" className="action-btn" onClick={handleClearQuery}>
                Clear search
              </button>
            </div>
          )}

          {!loading &&
            !loadError &&
            (hasQuery || hasFilters) &&
            unfilteredResults.length > 0 &&
            filteredResults.length === 0 && (
              <div className="state-box">
                <p className="state-title">
                  {unfilteredResults.length === 1
                    ? '1 matching company is hidden by your filters'
                    : `All ${unfilteredResults.length} matching companies are hidden by your filters`}
                </p>
                <p className="state-text">
                  Remove the State or Status filter to see all matching records.
                </p>
                <button type="button" className="action-btn" onClick={handleClearFilters}>
                  Clear filters
                </button>
              </div>
            )}

          {!loading && !loadError && (hasQuery || hasFilters) && filteredResults.length > 0 && (
            <>
              <div className="summary-bar">
                <p className="summary-count">
                  {filteredResults.length}{' '}
                  {pluralize(filteredResults.length, 'company', 'companies')} found
                </p>
              </div>

              <div className="results-table">
                <div className="col-headers" aria-hidden="true">
                  <span>Company name</span>
                  <span>State</span>
                  <span>Incorporated</span>
                  <span>Capital</span>
                  <span>Status</span>
                  <span>Company number</span>
                </div>

                {visibleGroups.map((group) => (
                  <CompanyGroup key={group.key} group={group} />
                ))}
              </div>

              {remainingCount > 0 && (
                <div className="show-more-wrap">
                  <button type="button" className="show-more-btn" onClick={handleShowMore}>
                    Show more ({remainingCount} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
