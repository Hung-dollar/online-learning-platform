import { useRef } from 'react';

export function Tabs({ tabs, activeTab, onChange, ariaLabel = 'Điều hướng tab' }) {
  const tabRefs = useRef([]);

  const handleKeyDown = (event, currentIndex) => {
    if (!tabs.length) return;
    let nextIndex = null;

    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const targetTab = tabs[nextIndex];
    const targetNode = tabRefs.current[nextIndex];
    onChange(targetTab.id);
    if (targetNode) {
      targetNode.focus();
      targetNode.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-6 overflow-x-auto border-b border-slate-300"
    >
      {tabs.map((tab, index) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={(e) => {
              onChange(tab.id);
              e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={`inline-flex shrink-0 items-center gap-2 py-3 text-sm font-medium whitespace-nowrap transition-colors ${
              active ? 'text-blue-700' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            {Icon ? <Icon className="h-4 w-4" /> : null}
            <span>{tab.label}</span>
            {tab.count !== undefined ? (
              <span
                className={`rounded px-1.5 py-0.5 text-xs ${
                  active ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
