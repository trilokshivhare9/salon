import React from 'react';
import { Check, Clock, Plus } from 'lucide-react';
import styles from '../styles/booking-flow.module.css';
import {
  formatCategoryEmoji,
  formatCategoryLabel,
  formatDuration,
  formatPrice,
  getCategoryColorTone,
} from '../utils/booking-helpers';

const DESC_TRUNCATE_AT = 68;

const TONE_CARD_CLASSES = {
  emerald: styles.cardToneEmerald,
  sky: styles.cardToneSky,
  teal: styles.cardToneTeal,
  violet: styles.cardToneViolet,
  amber: styles.cardToneAmber,
  rose: styles.cardToneRose,
};

const TONE_CHIP_CLASSES = {
  emerald: styles.catChipEmerald,
  sky: styles.catChipSky,
  teal: styles.catChipTeal,
  violet: styles.catChipViolet,
  amber: styles.catChipAmber,
  rose: styles.catChipRose,
};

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
  const catLabel = service.category ? formatCategoryLabel(service.category) : '';
  const catEmoji = catLabel
    ? formatCategoryEmoji(service.categoryIcon, service.category)
    : '';
  const tone = getCategoryColorTone(service.category || service.name);

  return (
    <div
      className={`${styles.serviceCard} ${TONE_CARD_CLASSES[tone] || ''} ${
        isSelected ? styles.serviceCardSelected : ''
      }`}
    >
      <div className={styles.serviceInfo}>
        <h3 className={styles.serviceTitle}>{service.name}</h3>

        <div className={styles.serviceMetaRow}>
          <span className={styles.durationChip}>
            <Clock size={10} />
            {formatDuration(service.durationMinutes)}
          </span>
          {catLabel ? (
            <span className={`${styles.catChip} ${TONE_CHIP_CLASSES[tone] || ''}`}>
              <span aria-hidden="true">{catEmoji}</span>
              <span>{catLabel}</span>
            </span>
          ) : null}
        </div>

        {desc ? (
          <p className={styles.serviceDescWrap}>
            {shownDesc}
            {isLongDesc ? (
              <button
                type="button"
                className={styles.descToggleBtn}
                onClick={() => onToggleExpand(service.id)}
              >
                {isExpanded ? 'Less' : 'More'}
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
              <Check size={12.5} strokeWidth={2.8} /> Added
            </>
          ) : (
            <>
              <Plus size={12.5} strokeWidth={2.6} /> Add
            </>
          )}
        </button>
      </div>
    </div>
  );
}
