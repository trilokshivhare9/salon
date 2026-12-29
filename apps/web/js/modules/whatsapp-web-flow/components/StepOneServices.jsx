import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import styles from '../styles/booking-flow.module.css';
import {
  AUDIENCE_OPTIONS,
  formatCategoryEmoji,
  formatCategoryLabel,
  isServiceAllowedForAudience,
} from '../utils/booking-helpers';
import { ServiceCard } from './ServiceCard';

export function StepOneServices({
  salon,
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
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const catPickerRef = useRef(null);

  useEffect(() => {
    if (!catMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (catPickerRef.current && !catPickerRef.current.contains(e.target)) {
        setCatMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [catMenuOpen]);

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
        map.set(catId, {
          id: catId,
          label: formatCategoryLabel(cat.name),
          emoji: formatCategoryEmoji(cat.icon, cat.name),
          count,
        });
      }
    }
    for (const svc of audienceServices) {
      const catId = svc.categoryId || svc.category || 'General';
      if (!map.has(catId)) {
        map.set(catId, {
          id: catId,
          label: formatCategoryLabel(svc.category || 'General'),
          emoji: formatCategoryEmoji(svc.categoryIcon, svc.category || 'General'),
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

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === effectiveCategoryId) || null,
    [categories, effectiveCategoryId],
  );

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
                <span aria-hidden="true">{g.badge}</span>
                <span>{g.label}</span>
              </button>
            ))}
          </div>
        ) : null}

        <div className={styles.searchFilterRow}>
          <div className={styles.searchWrap}>
            <Search size={14} className={styles.searchIcon} />
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Search services..."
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
                <X size={12} />
              </button>
            ) : null}
          </div>

          <div className={styles.catDropdownWrap} ref={catPickerRef}>
            <button
              type="button"
              className={`${styles.catDropdownBtn} ${
                effectiveCategoryId !== 'ALL' ? styles.catDropdownBtnActive : ''
              }`}
              onClick={() => setCatMenuOpen((v) => !v)}
              aria-expanded={catMenuOpen}
              aria-haspopup="listbox"
            >
              <span className={styles.catDropdownEmoji} aria-hidden="true">
                {selectedCategory ? selectedCategory.emoji : '✨'}
              </span>
              <span className={styles.catDropdownLabel}>
                {selectedCategory ? selectedCategory.label : 'All Categories'}
              </span>
              <ChevronDown
                size={13}
                className={`${styles.catChevron} ${
                  catMenuOpen ? styles.catChevronOpen : ''
                }`}
              />
            </button>

            {catMenuOpen ? (
              <div className={styles.catDropdownMenu} role="listbox" aria-label="Service Categories">
                <button
                  type="button"
                  role="option"
                  aria-selected={effectiveCategoryId === 'ALL'}
                  className={`${styles.catMenuItem} ${
                    effectiveCategoryId === 'ALL' ? styles.catMenuItemActive : ''
                  }`}
                  onClick={() => {
                    onSearchChange('');
                    onSelectCategory('ALL');
                    setCatMenuOpen(false);
                  }}
                >
                  <span className={styles.catMenuLeft}>
                    <span className={styles.catEmojiBox} aria-hidden="true">
                      ✨
                    </span>
                    <span className={styles.catMenuName}>All Categories</span>
                  </span>
                  <span className={styles.catMenuRight}>
                    <span className={styles.catMenuCount}>{audienceServices.length}</span>
                    {effectiveCategoryId === 'ALL' ? (
                      <Check size={13} className={styles.catMenuCheck} />
                    ) : null}
                  </span>
                </button>

                {categories.map((cat) => {
                  const active = effectiveCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`${styles.catMenuItem} ${
                        active ? styles.catMenuItemActive : ''
                      }`}
                      onClick={() => {
                        onSearchChange('');
                        onSelectCategory(cat.id);
                        setCatMenuOpen(false);
                      }}
                    >
                      <span className={styles.catMenuLeft}>
                        <span className={styles.catEmojiBox} aria-hidden="true">
                          {cat.emoji}
                        </span>
                        <span className={styles.catMenuName}>{cat.label}</span>
                      </span>
                      <span className={styles.catMenuRight}>
                        <span className={styles.catMenuCount}>{cat.count}</span>
                        {active ? (
                          <Check size={13} className={styles.catMenuCheck} />
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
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
            {searchQuery || effectiveCategoryId !== 'ALL' ? (
              <div>
                <button
                  type="button"
                  className={styles.emptyResetBtn}
                  onClick={() => {
                    onSearchChange('');
                    onSelectCategory('ALL');
                  }}
                >
                  Show all services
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
