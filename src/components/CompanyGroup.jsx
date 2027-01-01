import { useEffect, useRef, useState } from 'react';
import { formatDate, formatINR } from '../format.js';

function statusClassName(status) {
  switch (status) {
    case 'Active':
      return 'status-badge status-active';
    case 'Amalgamated':
      return 'status-badge status-amalgamated';
    case 'Strike Off':
      return 'status-badge status-strike-off';
    case 'Under Liquidation':
      return 'status-badge status-liquidation';
    default:
      return 'status-badge';
  }
}

function CopyNumberButton({ companyNumber }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(companyNumber);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      try {
        const el = document.createElement('textarea');
        el.value = companyNumber;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        ok = document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <button
      type="button"
      className={copied ? 'copy-btn copy-btn-done' : 'copy-btn'}
      onClick={handleCopy}
      aria-label={
        copied
          ? `Copied company number ${companyNumber}`
          : `Copy company number ${companyNumber}`
      }
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

function groupHeaderText(group) {
  if (group.hiddenCount > 0) {
    return `${group.items.length} of ${group.totalInGroup} shown, ${group.hiddenCount} hidden by filters`;
  }
  return `${group.totalInGroup} companies with similar names`;
}

export default function CompanyGroup({ group }) {
  const showHeader = group.totalInGroup > 1;

  return (
    <div className={showHeader ? 'group-block group-block-multi' : 'group-block'}>
      {showHeader && (
        <div className="group-header">
          <h2 className="group-title">{groupHeaderText(group)}</h2>
        </div>
      )}

      <ul className="company-list">
        {group.items.map((item) => {
          const { company, matchedBy } = item;
          const isOldMatch = matchedBy === 'old_name';
          const formattedDate = formatDate(company.incorporated);
          const formattedCapital = formatINR(company.paid_up_capital_inr);

          return (
            <li key={company.company_number} className="company-row">
              <div className="col-cell col-name">
                <p className="company-name">{company.name}</p>
                {company.old_name && (
                  <p className={isOldMatch ? 'old-name old-name-strong' : 'old-name'}>
                    Formerly: {company.old_name}
                  </p>
                )}
              </div>

              <div className="col-cell col-state desktop-only">{company.state}</div>
              <div className="col-cell col-date desktop-only">{formattedDate}</div>
              <div className="col-cell col-capital desktop-only">{formattedCapital}</div>

              <div className="col-cell col-status">
                <span className={statusClassName(company.status)}>{company.status}</span>
              </div>

              <p className="mobile-summary mobile-only">
                {company.state}, incorporated {formattedDate}
              </p>

              <div className="col-cell col-cin">
                <span className="mobile-capital mobile-only">{formattedCapital}</span>
                <div className="cin-row">
                  <code className="cin-code">{company.company_number}</code>
                  <CopyNumberButton companyNumber={company.company_number} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
