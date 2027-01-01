const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatINR(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value ?? '—');
  return inrFormatter.format(num);
}

export function formatDate(isoString) {
  if (!isoString || typeof isoString !== 'string') return '—';
  const match = isoString.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoString;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return isoString;
  return dateFormatter.format(date);
}

function compareWithinGroup(a, b) {
  const aActive = a.company.status === 'Active' ? 1 : 0;
  const bActive = b.company.status === 'Active' ? 1 : 0;
  if (bActive !== aActive) return bActive - aActive;

  const aDate = a.company.incorporated || '';
  const bDate = b.company.incorporated || '';
  if (bDate !== aDate) return bDate.localeCompare(aDate);

  return (a.company.company_number || '').localeCompare(b.company.company_number || '');
}

/**
 * Group filtered results by groupKey while preserving group order.
 * Within each group, Active companies come first, then newest incorporated date.
 * totalInGroup comes from unfilteredItems so counts stay honest when filters hide rows.
 */
export function groupResults(unfilteredItems, filteredItems) {
  const totalByGroup = new Map();
  for (const item of unfilteredItems) {
    totalByGroup.set(item.groupKey, (totalByGroup.get(item.groupKey) || 0) + 1);
  }

  const groupMap = new Map();
  const orderedGroups = [];

  for (const item of filteredItems) {
    let group = groupMap.get(item.groupKey);
    if (!group) {
      group = {
        key: item.groupKey,
        items: [],
        totalInGroup: totalByGroup.get(item.groupKey) || 0,
        hiddenCount: 0,
      };
      groupMap.set(item.groupKey, group);
      orderedGroups.push(group);
    }
    group.items.push(item);
  }

  for (const group of orderedGroups) {
    group.hiddenCount = Math.max(0, group.totalInGroup - group.items.length);
    group.items.sort(compareWithinGroup);
  }

  return orderedGroups;
}

/**
 * Return whole groups until at least minRows items are included.
 * Never splits a group in half.
 */
export function sliceWholeGroups(groups, minRows) {
  const visibleGroups = [];
  let visibleCount = 0;

  for (const group of groups) {
    if (visibleCount >= minRows && visibleGroups.length > 0) {
      break;
    }
    visibleGroups.push(group);
    visibleCount += group.items.length;
  }

  return { visibleGroups, visibleCount };
}

export function readParamsFromUrl(searchString) {
  const params = new URLSearchParams(searchString);
  return {
    q: params.get('q') || '',
    state: params.get('state') || '',
    status: params.get('status') || '',
  };
}

export function buildUrlSearch({ q, state, status }) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (state) params.set('state', state);
  if (status) params.set('status', status);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
