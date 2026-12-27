import React, { useMemo } from 'react';
import { CheckCircle2, Lock, Search, X } from 'lucide-react';
import styles from '../styles/booking-flow.module.css';
import {
  AUDIENCE_OPTIONS,
  formatCategoryLabel,
  isServiceAllowedForAudience,
} from '../utils/booking-helpers';
import { ServiceCard } from './ServiceCard';

export function StepOneServices({
  salon,
  maskedPhone,
  availableGenders,
  selectedGender,
  onSelectGender,
  searchQuery,
  onSearchChange,
  activeCategoryId,
  onSelectCategory,
  selectedServiceIds,
  onToggleService,
  expandedDescIds,
  onToggleExpandDesc,
  notice,
  onDismissNotice,
}) {
  const allServices = salon?.services || [];
  const selectedSet = useMemo(() => new Set(selectedServiceIds), [selectedServiceIds]);

  const audienceServices = useMemo(() => {
    if (!selectedGender) return allServices;
    return allServices.filter((svc) =>
      isServiceAllowedForAudience(svc.targetGender || 'UNISEX', selectedGender),
    );
  }, [allServices, selectedGender]);

  const categories = useMemo(() => {
    const map = new Map();
    for (const cat of salon?.categories || []) {
      const catId = cat.id || cat.name;
      const count = audienceServices.filter((s) => (s.categoryId || s.category) === catId).length;
      if (count > 0) {
        map.set(catId, { id: catId, label: formatCategoryLabel(cat.name), count });
      }
    }
    for (const svc of audienceServices) {
      const catId = svc.categoryId || svc.category || 'General';
      if (!map.has(catId)) {
        map.set(catId, {
          id: catId,
          label: formatCategoryLabel(svc.category || 'General'),
          count: audienceServices.filter((s) => (s.categoryId || s.category || 'General') === catId).length,
        });
      }
    }
    return Array.from(map.values());
  }, [salon?.categories, audienceServices]);

  const effectiveCategoryId = useMemo(() => {
    if (activeCategoryId === 'ALL') return 'ALL';
    return categories.some((c) => c.id === activeCategoryId) ? activeCategoryId : 'ALL';
  }, [activeCategoryId, categories]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return audienceServices.filter((svc) => {
      const catId = svc.categoryId || svc.category || 'General';
      if (!q && effectiveCategoryId !== 'ALL' && catId !== effectiveCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        String(svc.name || '').toLowerCase().includes(q) ||
        String(svc.description || '').toLowerCase().includes(q) ||
        String(svc.category || '').toLowerCase().includes(q)
      );
    });
  }, [audienceServices, effectiveCategoryId, searchQuery]);

  const visibleGenders = useMemo(
    () => AUDIENCE_OPTIONS.filter((g) => availableGenders.includes(g.id)),
    [availableGenders],
  );

  return (
    <>
      <div className={styles.controlsCard}>
        <div className={styles.trustStrip}>
          <span className={styles.trustBadge}>
            <CheckCircle2 size={13} />
            Pay at Salon • Instant Booking
          </span>
          {maskedPhone ? (
            <span className={styles.phoneBadge}>
              <Lock size={11} />
              {maskedPhone}
            </span>
          ) : null}
        </div>

        {visibleGenders.length > 1 ? (
          <div className={styles.segmentedBar} role="tablist" aria-label="Booking For">
            {visibleGenders.map((g) => (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={selectedGender === g.id}
                className={`${styles.segmentBtn} ${
                  selectedGender === g.id ? styles.segmentBtnActive : ''
                }`}
                onClick={() => onSelectGender(g.id)}
              >
                {g.label}
              </button>
            ))}
          </div>
        ) : null}

        <div className={styles.searchWrap}>
          <Search size={16} className={styles.searchIcon} />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search haircut, beard, facial..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search salon services"
          />
          {searchQuery ? (
            <button
              type="button"
              className={styles.searchClearBtn}
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          ) : null}
        </div>

        <nav className={styles.catTabs} aria-label="Service Categories">
          <button
            type="button"
            className={`${styles.catTab} ${
              effectiveCategoryId === 'ALL' && !searchQuery.trim() ? styles.catTabActive : ''
            }`}
            onClick={() => {
              onSearchChange('');
              onSelectCategory('ALL');
            }}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`${styles.catTab} ${
                effectiveCategoryId === cat.id && !searchQuery.trim() ? styles.catTabActive : ''
              }`}
              onClick={() => {
                onSearchChange('');
                onSelectCategory(cat.id);
              }}
            >
              {cat.label}
            </button>
          ))}
        </nav>
      </div>

      {notice ? (
        <div
          className={`${styles.noticeBanner} ${
            notice.tone === 'error'
              ? styles.noticeError
              : notice.tone === 'warn'
                ? styles.noticeWarn
                : styles.noticeInfo
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className={styles.descToggleBtn}
            onClick={onDismissNotice}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <main className={styles.mainBody}>
        {!selectedGender && visibleGenders.length > 1 ? (
          <div className={styles.emptyBox}>
            Please select <strong>Men</strong>, <strong>Women</strong>, or <strong>Kids</strong> above to view eligible services.
          </div>
        ) : filteredServices.length === 0 ? (
          <div className={styles.emptyBox}>
            No services match your filter.
            {searchQuery ? (
              <div>
                <button
                  type="button"
                  className={styles.emptyResetBtn}
                  onClick={() => onSearchChange('')}
                >
                  Clear search
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className={styles.serviceList}>
            {filteredServices.map((svc) => (
              <ServiceCard
                key={svc.id}
                service={svc}
                isSelected={selectedSet.has(svc.id)}
                isExpanded={expandedDescIds.has(svc.id)}
                onToggleSelect={onToggleService}
                onToggleExpand={onToggleExpandDesc}
              />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
