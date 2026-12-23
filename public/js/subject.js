/**
 * public/js/subject.js
 * ---------------------------------------------------------------------------
 * Single-subject page logic. Parses the subject slug from the URL path
 * (`/subjects/:slug`), fetches /api/subjects/:slug, and renders the header
 * and topic grid.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;

  var CATEGORY_LABELS = {
    'basic-sciences': 'Basic Sciences',
    'clinical-medicine': 'Clinical Medicine',
    'surgical-sciences': 'Surgical Sciences',
    'other-disciplines': 'Other',
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getSlugFromPath() {
    var parts = window.location.pathname.split('/').filter(Boolean);
    // /subjects/cardiology → ['subjects', 'cardiology']
    if (parts.length >= 2 && parts[0] === 'subjects') {
      return decodeURIComponent(parts[1]);
    }
    return null;
  }

  function setBreadcrumb(text) {
    var el = document.querySelector('[data-breadcrumb-current]');
    if (el) el.textContent = text;
  }

  function renderHeader(subject) {
    var header = document.querySelector('[data-subject-header]');
    if (!header) return;
    var category = subject.category || 'other-disciplines';
    var label = CATEGORY_LABELS[category] || category;

    header.innerHTML =
      '<div class="page-header__row">' +
      '<h1 class="page-header__title">' +
      escapeHtml(subject.name || 'Subject') +
      '</h1>' +
      '<span class="subject-card__category subject-card__category--' +
      escapeHtml(category) +
      '">' +
      escapeHtml(label) +
      '</span>' +
      '</div>' +
      (subject.description
        ? '<p class="page-header__subtitle">' + escapeHtml(subject.description) + '</p>'
        : '');
  }

  function renderTopicCard(topic, subjectSlug) {
    return (
      '<article class="topic-card">' +
      '<div class="topic-card__body">' +
      '<h3 class="topic-card__name">' +
      escapeHtml(topic.name || 'Topic') +
      '</h3>' +
      (topic.description
        ? '<p class="topic-card__description">' + escapeHtml(topic.description) + '</p>'
        : '') +
      '</div>' +
      '<a class="btn btn-primary btn-sm topic-card__cta" href="/quiz?subject=' +
      encodeURIComponent(subjectSlug) +
      '&topic=' +
      encodeURIComponent(topic.slug || '') +
      '" aria-label="Practise ' +
      escapeHtml(topic.name || 'topic') +
      '">' +
      'Practise' +
      '</a>' +
      '</article>'
    );
  }

  function renderTopics(subject, subjectSlug) {
    var grid = document.querySelector('[data-topic-grid]');
    if (!grid) return;
    var topics = Array.isArray(subject.topics) ? subject.topics : [];
    var subjectName = subject.name || subjectSlug;

    if (topics.length === 0) {
      grid.innerHTML =
        '<div class="empty-state">' +
        '<h2 class="empty-state__title">No topics yet</h2>' +
        '<p class="empty-state__body">Be the first to add a topic for ' +
        escapeHtml(subjectName) +
        '.</p>' +
        '</div>' +
        renderCreateTopicForm();
      wireCreateTopicForm(grid, subjectSlug);
      return;
    }

    // Non-empty — add a header with an "Add topic" button above the grid
    var section = grid.closest('.section') || grid.parentNode;
    var header = section.querySelector('[data-topics-header]');
    if (!header) {
      header = document.createElement('div');
      header.className = 'topics-header';
      header.setAttribute('data-topics-header', '');
      section.insertBefore(header, grid);
    }
    header.innerHTML =
      '<h2 class="topics-header__title">Topics (' +
      topics.length +
      ')</h2>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-add-topic>+ Add topic</button>';
    header.querySelector('[data-add-topic]').addEventListener('click', function () {
      showInlineTopicForm(grid, subjectSlug);
    });

    grid.innerHTML = topics
      .map(function (t) {
        return renderTopicCard(t, subjectSlug);
      })
      .join('');
  }

  function renderCreateTopicForm() {
    return (
      '<form class="inline-create-form" data-create-topic-form novalidate>' +
      '<div class="inline-create-form__row">' +
      '<input type="text" name="name" class="inline-create-form__input" ' +
      'placeholder="Topic name (e.g. Heart Failure)" required maxlength="150" />' +
      '<button type="submit" class="btn btn-primary" data-create-topic-submit>Create topic</button>' +
      '</div>' +
      '<input type="text" name="slug" class="inline-create-form__input" ' +
      'placeholder="Slug (optional — auto-generated)" maxlength="100" />' +
      '<p class="inline-create-form__error is-hidden" data-create-topic-error role="alert"></p>' +
      '</form>'
    );
  }

  function showInlineTopicForm(grid, subjectSlug) {
    if (grid.querySelector('[data-create-topic-form]')) return;
    grid.insertAdjacentHTML('afterbegin', renderCreateTopicForm());
    wireCreateTopicForm(grid, subjectSlug);
  }

  function wireCreateTopicForm(grid, subjectSlug) {
    var form = grid.querySelector('[data-create-topic-form]');
    if (!form || form.dataset.wired === '1') return;
    form.dataset.wired = '1';

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var submit = form.querySelector('[data-create-topic-submit]');
      var errEl = form.querySelector('[data-create-topic-error]');
      var nameInput = form.querySelector('input[name="name"]');
      var slugInput = form.querySelector('input[name="slug"]');

      var name = (nameInput.value || '').trim();
      if (!name) {
        if (errEl) {
          errEl.textContent = 'Name is required.';
          errEl.classList.remove('is-hidden');
        }
        return;
      }

      var body = { name: name, subject: subjectSlug };
      var slug = (slugInput.value || '').trim();
      if (slug) body.slug = slug;

      submit.disabled = true;
      submit.classList.add('btn-loading');
      if (errEl) errEl.classList.add('is-hidden');

      try {
        await api.post('/api/topics', body);
        window.location.reload();
      } catch (err) {
        submit.disabled = false;
        submit.classList.remove('btn-loading');
        if (errEl) {
          errEl.textContent = (err && err.message) || 'Failed to create topic.';
          errEl.classList.remove('is-hidden');
        }
      }
    });
  }

  function showError(title, message) {
    setBreadcrumb('Not found');
    var header = document.querySelector('[data-subject-header]');
    if (header) {
      header.innerHTML =
        '<div class="page-header__row">' +
        '<h1 class="page-header__title">' +
        escapeHtml(title) +
        '</h1>' +
        '</div>' +
        (message ? '<p class="page-header__subtitle">' + escapeHtml(message) + '</p>' : '');
    }
    var grid = document.querySelector('[data-topic-grid]');
    if (grid) {
      grid.innerHTML =
        '<div class="empty-state">' +
        '<h2 class="empty-state__title">' +
        escapeHtml(title) +
        '</h2>' +
        '<p class="empty-state__body">' +
        escapeHtml(message || 'Try heading back to the subjects list.') +
        '</p>' +
        '<p style="margin-top: 1rem;"><a href="/subjects" class="btn btn-primary">Back to subjects</a></p>' +
        '</div>';
    }
  }

  async function updateOfflinePanel(slug) {
    var panel = document.querySelector('[data-offline-panel]');
    if (!panel) return;
    panel.hidden = false;

    var statusEl = panel.querySelector('[data-download-status]');
    var button = panel.querySelector('[data-download-bundle]');
    var labelEl = panel.querySelector('[data-download-label]');
    if (!statusEl || !button || !labelEl) return;

    function setStatus(text, className) {
      statusEl.textContent = text;
      statusEl.className = 'offline-panel__status' + (className ? ' ' + className : '');
    }

    async function refresh() {
      if (!window.MedPrep || !window.MedPrep.bundle) {
        setStatus('Offline support unavailable in this browser', 'offline-panel__status--error');
        button.hidden = true;
        return;
      }
      try {
        var cached = await window.MedPrep.bundle.getCached(slug);
        if (cached) {
          setStatus(
            'Downloaded (v' + (cached.bundleVersion || '').slice(0, 8) + ')',
            'offline-panel__status--downloaded'
          );
          labelEl.textContent = 'Check for updates';
          button.className = 'btn btn-secondary btn-sm';
        } else {
          setStatus('Not downloaded');
          labelEl.textContent = 'Download for offline';
          button.className = 'btn btn-primary btn-sm';
        }
      } catch (err) {
        setStatus('Could not read cache', 'offline-panel__status--error');
      }
    }

    button.onclick = async function () {
      button.disabled = true;
      var originalLabel = labelEl.textContent;
      labelEl.textContent = 'Downloading…';
      try {
        await window.MedPrep.bundle.download(slug);
        await refresh();
      } catch (err) {
        setStatus('Download failed: ' + (err.message || 'unknown'), 'offline-panel__status--error');
        labelEl.textContent = originalLabel;
      } finally {
        button.disabled = false;
      }
    };

    await refresh();
  }

  async function getBundleFromCache(slug) {
    try {
      if (!window.MedPrep || !window.MedPrep.bundle) return null;
      return await window.MedPrep.bundle.getCached(slug);
    } catch {
      return null;
    }
  }

  function renderSubjectFromBundle(bundle, slug) {
    var subject = {
      name: (bundle.subject && bundle.subject.name) || slug,
      slug: slug,
      category: (bundle.subject && bundle.subject.category) || 'other-disciplines',
      description: '',
      topics: bundle.topics || [],
    };
    setBreadcrumb(subject.name);
    renderHeader(subject);
    renderTopics(subject, slug);
    document.title = subject.name + ' — MedPrep AI';
    updateOfflinePanel(slug);
  }

  async function loadSubject() {
    var slug = getSlugFromPath();
    if (!slug) {
      showError('Subject not specified', 'No subject slug was provided in the URL.');
      return;
    }

    // Offline: go straight to bundle
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      var cachedOffline = await getBundleFromCache(slug);
      if (cachedOffline) {
        renderSubjectFromBundle(cachedOffline, slug);
        return;
      }
    }

    try {
      var subject = await api.get('/api/subjects/' + encodeURIComponent(slug));
      setBreadcrumb(subject.name || slug);
      renderHeader(subject);
      renderTopics(subject, slug);
      document.title = (subject.name || 'Subject') + ' — MedPrep AI';
      updateOfflinePanel(slug);
    } catch (err) {
      if (err && err.status === 404) {
        showError(
          'Subject not found',
          'The subject "' + slug + '" does not exist. It may have been removed.'
        );
        return;
      }
      var cachedBundle = await getBundleFromCache(slug);
      if (cachedBundle) {
        renderSubjectFromBundle(cachedBundle, slug);
        return;
      }
      showError(
        'Could not load subject',
        (err && err.message) || 'Something went wrong. Please try again.'
      );
    }
  }

  function boot() {
    loadSubject();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

