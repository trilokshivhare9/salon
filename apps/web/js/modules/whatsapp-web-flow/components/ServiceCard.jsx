import React from 'react';
import { Check, Plus } from 'lucide-react';
import styles from '../styles/booking-flow.module.css';
import { formatDuration, formatPrice } from '../utils/booking-helpers';

const DESC_TRUNCATE_AT = 76;

export function ServiceCard({
  service,
  isSelected,
  isExpanded,
  onToggleSelect,
  onToggleExpand,
}) {
  const desc = String(service.description || '').trim();
  const isLongDesc = desc.length > DESC_TRUNCATE_AT;
  const shownDesc =
    isLongDesc && !isExpanded ? `${desc.slice(0, DESC_TRUNCATE_AT).trim()}…` : desc;

  return (
    <div
      className={`${styles.serviceCard} ${isSelected ? styles.serviceCardSelected : ''}`}
    >
      <div className={styles.serviceInfo}>
        <h3 className={styles.serviceTitle}>{service.name}</h3>
        <p className={styles.serviceMeta}>{formatDuration(service.durationMinutes)}</p>

        {desc ? (
          <p className={styles.serviceDescWrap}>
            {shownDesc}
            {isLongDesc ? (
              <button
                type="button"
                className={styles.descToggleBtn}
                onClick={() => onToggleExpand(service.id)}
              >
                {isExpanded ? 'Show less' : 'Show more'}
              </button>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className={styles.serviceRight}>
        <span className={styles.servicePrice}>{formatPrice(service.price)}</span>
        <button
          type="button"
          className={`${styles.addBtn} ${isSelected ? styles.addBtnSelected : ''}`}
          onClick={() => onToggleSelect(service.id)}
          aria-pressed={isSelected}
        >
          {isSelected ? (
            <>
              <Check size={14} strokeWidth={2.6} /> Added
            </>
          ) : (
            <>
              <Plus size={14} strokeWidth={2.5} /> Add
            </>
          )}
        </button>
      </div>
    </div>
  );
}
