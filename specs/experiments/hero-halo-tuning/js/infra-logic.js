const ALL_FILTER_ID = 'all';

export function filterServices(services, filterId) {
  return services.filter((service) => filterId === ALL_FILTER_ID || service.status === filterId);
}

// Пустой список видимых означает отсутствие выбора: подробности очищаются.
export function nextSelectedId(currentId, visibleIds) {
  if (visibleIds.length === 0) return null;
  return visibleIds.includes(currentId) ? currentId : visibleIds[0];
}

export function countByStatus(services) {
  return {
    running: filterServices(services, 'running').length,
    attention: filterServices(services, 'attention').length,
  };
}
