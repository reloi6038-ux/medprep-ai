/**
 * public/js/admin.js
 * ---------------------------------------------------------------------------
 * Admin content management UI.
 *
 * Auth model:
 *   - User enters ADMIN_KEY
 *   - Key is verified via GET /api/admin/verify
 *   - On success, stored in sessionStorage (cleared on tab close)
 *   - On failure, error shown
 *
 * Screens:
 *   - Auth gate (data-admin-gate)
 *   - Main content (data-admin-main) with two sections: Subjects, Topics
 *
 * Each section has an inline add/edit form + list with edit/delete actions.
 * All write calls use the X-Admin-Key header via raw fetch (MedPrep.api
 * does not support per-call custom headers).
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var STORAGE_KEY = 'medprep.adminKey';

  var state = {
    subjects: [],
    topics: [],
    editingSubjectId: null,
    editingTopicId: null,
    topicFilterSubject: '',
  };

  // ---------- helpers ----------

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
  }

  function getKey() {
    try {
      return window.sessionStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return '';
    }
  }

  function setKey(k) {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, k);
    } catch {
      /* ignore */
    }
  }

  function clearKey() {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  async function adminFetch(method, path, body) {
    var key = getKey();
    var headers = {
      Accept: 'application/json',
      'X-Admin-Key': key,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    var res = await fetch(path, {
      method: method,
      headers: headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });

    var json = null;
    try {
      json = await res.json();
    } catch {
      /* ignore */
    }

    if (!res.ok) {
      if (res.status === 401) {
        // Do NOT show the gate here — let the caller decide.
        // The verify step is the only place that reverts to the gate.
        clearKey();
        throw new Error('UNAUTHORIZED');
      }
      var message =
        (json && json.error && json.error.message) || 'Request failed (' + res.status + ')';
      throw new Error(message);
    }

    return json && typeof json === 'object' && 'data' in json ? json.data : json;
  }

  // ---------- auth gate ----------

  function showAuthGate(errorMessage) {
    var gate = document.querySelector('[data-admin-gate]');
    var main = document.querySelector('[data-admin-main]');
    if (gate) gate.hidden = false;
    if (main) main.hidden = true;

    var errEl = document.querySelector('[data-auth-error]');
    if (errEl) {
      if (errorMessage) {
        errEl.textContent = errorMessage;
        errEl.classList.remove('is-hidden');
      } else {
        errEl.classList.add('is-hidden');
      }
    }
  }

  function showAdminMain() {
    var gate = document.querySelector('[data-admin-gate]');
    var main = document.querySelector('[data-admin-main]');
    if (gate) gate.hidden = true;
    if (main) main.hidden = false;
  }

  async function wireAuthForm() {
    var form = document.querySelector('[data-auth-form]');
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var input = form.querySelector('input[name="adminKey"]');
      var submit = form.querySelector('[data-auth-submit]');
      var key = (input.value || '').trim();
      if (!key) return;

      submit.disabled = true;
      submit.classList.add('btn-loading');
      submit.textContent = 'Verifying…';

      // STEP 1: verify the key. Only failures here revert to the gate.
      try {
        var res = await fetch('/api/admin/verify', {
          headers: { 'X-Admin-Key': key },
        });
        if (!res.ok) {
          throw new Error(
            res.status === 401 ? 'Invalid admin key.' : 'Verification failed (' + res.status + ')'
          );
        }
      } catch (err) {
        console.error('[admin] verify failed:', err);
        showAuthGate(err.message || 'Invalid admin key.');
        submit.disabled = false;
        submit.classList.remove('btn-loading');
        submit.textContent = 'Unlock';
        return;
      }

      // STEP 2: key is valid — switch to the main view
      setKey(key);
      showAdminMain();

      // STEP 3: load data. Errors stay on the main view, never back to the gate.
      try {
        await loadAll();
      } catch (err) {
        console.error('[admin] loadAll failed:', err);
      }

      submit.disabled = false;
      submit.classList.remove('btn-loading');
      submit.textContent = 'Unlock';
    });
  }

  function wireLogout() {
    var btn = document.querySelector('[data-logout]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      clearKey();
      showAuthGate();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // ---------- subject rendering ----------

  function renderSubjects() {
    var list = document.querySelector('[data-subjects-list]');
    var count = document.querySelector('[data-subjects-count]');
    if (!list) return;

    if (count) count.textContent = state.subjects.length + ' total';

    if (state.subjects.length === 0) {
      list.innerHTML =
        '<li class="admin-list__empty">No subjects yet. Add the first one above.</li>';
      return;
    }

    list.innerHTML = state.subjects
      .map(function (s) {
        var catLabel = (s.category || '').replace(/-/g, ' ');
        var inactiveClass = s.isActive === false ? ' admin-item--inactive' : '';
        var inactiveBadge =
          s.isActive === false
            ? '<span class="admin-badge admin-badge--inactive">Inactive</span>'
            : '';
        return (
          '<li class="admin-item' +
          inactiveClass +
          '" data-subject-id="' +
          escapeHtml(s._id) +
          '">' +
          '<div class="admin-item__main">' +
          '<p class="admin-item__name">' +
          escapeHtml(s.name) +
          inactiveBadge +
          '</p>' +
          '<p class="admin-item__slug">/' +
          escapeHtml(s.slug) +
          '</p>' +
          '<div class="admin-item__meta">' +
          '<span class="admin-badge admin-badge--' +
          escapeHtml(s.category || 'other-disciplines') +
          '">' +
          escapeHtml(catLabel) +
          '</span>' +
          '<span class="admin-badge admin-badge--topics">' +
          (s.topicCount || 0) +
          ' topics</span>' +
          '</div>' +
          '</div>' +
          '<div class="admin-item__actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-edit-subject="' +
          escapeHtml(s._id) +
          '">Edit</button>' +
          (s.isActive === false
            ? '<button type="button" class="btn btn-primary btn-sm" data-restore-subject="' +
              escapeHtml(s._id) +
              '">Restore</button>'
            : '<button type="button" class="btn btn-danger btn-sm" data-delete-subject="' +
              escapeHtml(s._id) +
              '">Delete</button>') +
          '</div>' +
          '</li>'
        );
      })
      .join('');
  }

  // ---------- topic rendering ----------

  function renderTopics() {
    var list = document.querySelector('[data-topics-list]');
    var count = document.querySelector('[data-topics-count]');
    if (!list) return;

    if (count) count.textContent = state.topics.length + ' total';

    if (state.topics.length === 0) {
      list.innerHTML = '<li class="admin-list__empty">No topics yet. Add the first one above.</li>';
      return;
    }

    list.innerHTML = state.topics
      .map(function (t) {
        var subjectName = t.subject && t.subject.name ? t.subject.name : '(unknown subject)';
        var subjectSlug = t.subject && t.subject.slug ? t.subject.slug : '';
        var inactiveClass = t.isActive === false ? ' admin-item--inactive' : '';
        var inactiveBadge =
          t.isActive === false
            ? '<span class="admin-badge admin-badge--inactive">Inactive</span>'
            : '';
        return (
          '<li class="admin-item' +
          inactiveClass +
          '" data-topic-id="' +
          escapeHtml(t._id) +
          '">' +
          '<div class="admin-item__main">' +
          '<p class="admin-item__name">' +
          escapeHtml(t.name) +
          inactiveBadge +
          '</p>' +
          '<p class="admin-item__slug">' +
          escapeHtml(subjectSlug) +
          ' / ' +
          escapeHtml(t.slug) +
          '</p>' +
          '<div class="admin-item__meta">' +
          '<span class="admin-badge admin-badge--topics">' +
          escapeHtml(subjectName) +
          '</span>' +
          '</div>' +
          '</div>' +
          '<div class="admin-item__actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-edit-topic="' +
          escapeHtml(t._id) +
          '">Edit</button>' +
          (t.isActive === false
            ? '<button type="button" class="btn btn-primary btn-sm" data-restore-topic="' +
              escapeHtml(t._id) +
              '">Restore</button>'
            : '<button type="button" class="btn btn-danger btn-sm" data-delete-topic="' +
              escapeHtml(t._id) +
              '">Delete</button>') +
          '</div>' +
          '</li>'
        );
      })
      .join('');
  }

  // ---------- subject form ----------

  function resetSubjectForm() {
    var form = document.querySelector('[data-subject-form]');
    if (!form) return;
    form.reset();
    form.querySelector('input[name="id"]').value = '';
    state.editingSubjectId = null;
    var submit = form.querySelector('[data-subject-submit]');
    var cancel = form.querySelector('[data-subject-cancel]');
    if (submit) submit.textContent = 'Create subject';
    if (cancel) cancel.classList.add('is-hidden');
    clearFormError(form.querySelector('[data-subject-error]'));
  }

  function clearFormError(el) {
    if (!el) return;
    el.textContent = '';
    el.classList.add('is-hidden');
  }

  function showFormError(el, message) {
    if (!el) return;
    el.textContent = message;
    el.classList.remove('is-hidden');
  }

  function wireSubjectForm() {
    var form = document.querySelector('[data-subject-form]');
    if (!form) return;

    // Live slug hint
    var nameInput = form.querySelector('input[name="name"]');
    var slugInput = form.querySelector('input[name="slug"]');
    var hint = form.querySelector('[data-subject-slug-hint]');
    if (nameInput && hint) {
      nameInput.addEventListener('input', function () {
        if (!slugInput.value) {
          var s = slugify(nameInput.value);
          hint.textContent = s ? 'Will be: ' + s : 'Auto-generated from the name.';
        }
      });
    }

    var cancelBtn = form.querySelector('[data-subject-cancel]');
    if (cancelBtn) cancelBtn.addEventListener('click', resetSubjectForm);

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      clearFormError(form.querySelector('[data-subject-error]'));

      var data = new FormData(form);
      var id = data.get('id');
      var payload = {
        name: String(data.get('name') || '').trim(),
        slug: String(data.get('slug') || '').trim(),
        category: String(data.get('category') || ''),
        description: String(data.get('description') || ''),
        order: parseInt(data.get('order'), 10) || 0,
      };

      if (!payload.name) {
        showFormError(form.querySelector('[data-subject-error]'), 'Name is required.');
        return;
      }
      if (!payload.category) {
        showFormError(form.querySelector('[data-subject-error]'), 'Category is required.');
        return;
      }
      if (!payload.slug) delete payload.slug;

      var submit = form.querySelector('[data-subject-submit]');
      submit.disabled = true;
      submit.classList.add('btn-loading');

      try {
        if (id) {
          await adminFetch('PUT', '/api/subjects/' + encodeURIComponent(id), payload);
        } else {
          await adminFetch('POST', '/api/subjects', payload);
        }
        resetSubjectForm();
        await loadSubjects();
        await populateSubjectSelect();
        await loadTopics();
      } catch (err) {
        showFormError(form.querySelector('[data-subject-error]'), err.message || 'Failed.');
      } finally {
        submit.disabled = false;
        submit.classList.remove('btn-loading');
      }
    });
  }

  function startEditSubject(id) {
    var subject = state.subjects.find(function (s) {
      return s._id === id;
    });
    if (!subject) return;
    var form = document.querySelector('[data-subject-form]');
    if (!form) return;

    form.querySelector('input[name="id"]').value = subject._id;
    form.querySelector('input[name="name"]').value = subject.name || '';
    form.querySelector('input[name="slug"]').value = subject.slug || '';
    form.querySelector('select[name="category"]').value = subject.category || '';
    form.querySelector('input[name="order"]').value = subject.order || 0;
    form.querySelector('textarea[name="description"]').value = subject.description || '';

    state.editingSubjectId = subject._id;
    var submit = form.querySelector('[data-subject-submit]');
    var cancel = form.querySelector('[data-subject-cancel]');
    if (submit) submit.textContent = 'Save changes';
    if (cancel) cancel.classList.remove('is-hidden');

    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function deleteSubject(id) {
    if (
      !window.confirm(
        'Delete this subject? Questions attached to it will still exist but the subject will be hidden.'
      )
    )
      return;
    try {
      await adminFetch('DELETE', '/api/subjects/' + encodeURIComponent(id));
      await loadSubjects();
      await populateSubjectSelect();
      await loadTopics();
    } catch (err) {
      window.alert('Could not delete: ' + (err.message || 'unknown error'));
    }
  }

  async function restoreSubject(id) {
    try {
      await adminFetch('PUT', '/api/subjects/' + encodeURIComponent(id), { isActive: true });
      await loadSubjects();
      await populateSubjectSelect();
    } catch (err) {
      window.MedPrep.toast.error('Could not restore: ' + (err.message || 'unknown error'));
    }
  }

  // ---------- topic form ----------

  function resetTopicForm() {
    var form = document.querySelector('[data-topic-form]');
    if (!form) return;
    form.reset();
    form.querySelector('input[name="id"]').value = '';
    state.editingTopicId = null;
    var submit = form.querySelector('[data-topic-submit]');
    var cancel = form.querySelector('[data-topic-cancel]');
    if (submit) submit.textContent = 'Create topic';
    if (cancel) cancel.classList.add('is-hidden');
    clearFormError(form.querySelector('[data-topic-error]'));
  }

  function populateSubjectSelect() {
    var select = document.querySelector('[data-topic-subject]');
    if (!select) return;
    var current = select.value;
    var optionsHtml = state.subjects
      .filter(function (s) {
        return s.isActive !== false;
      })
      .map(function (s) {
        return '<option value="' + escapeHtml(s.slug) + '">' + escapeHtml(s.name) + '</option>';
      })
      .join('');
    select.innerHTML = '<option value="">Choose a subject…</option>' + optionsHtml;
    if (current) select.value = current;
  }

  function wireTopicForm() {
    var form = document.querySelector('[data-topic-form]');
    if (!form) return;

    var nameInput = form.querySelector('input[name="name"]');
    var slugInput = form.querySelector('input[name="slug"]');
    var hint = form.querySelector('[data-topic-slug-hint]');
    if (nameInput && hint) {
      nameInput.addEventListener('input', function () {
        if (!slugInput.value) {
          var s = slugify(nameInput.value);
          hint.textContent = s ? 'Will be: ' + s : 'Auto-generated from the name.';
        }
      });
    }

    var cancelBtn = form.querySelector('[data-topic-cancel]');
    if (cancelBtn) cancelBtn.addEventListener('click', resetTopicForm);

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      clearFormError(form.querySelector('[data-topic-error]'));

      var data = new FormData(form);
      var id = data.get('id');
      var payload = {
        name: String(data.get('name') || '').trim(),
        slug: String(data.get('slug') || '').trim(),
        subject: String(data.get('subject') || ''),
        description: String(data.get('description') || ''),
        order: parseInt(data.get('order'), 10) || 0,
      };

      if (!id && !payload.subject) {
        showFormError(form.querySelector('[data-topic-error]'), 'Subject is required.');
        return;
      }
      if (!payload.name) {
        showFormError(form.querySelector('[data-topic-error]'), 'Name is required.');
        return;
      }
      if (!payload.slug) delete payload.slug;
      if (id) delete payload.subject; // subject not editable after creation

      var submit = form.querySelector('[data-topic-submit]');
      submit.disabled = true;
      submit.classList.add('btn-loading');

      try {
        if (id) {
          await adminFetch('PUT', '/api/topics/' + encodeURIComponent(id), payload);
        } else {
          await adminFetch('POST', '/api/topics', payload);
        }
        resetTopicForm();
        await loadTopics();
      } catch (err) {
        showFormError(form.querySelector('[data-topic-error]'), err.message || 'Failed.');
      } finally {
        submit.disabled = false;
        submit.classList.remove('btn-loading');
      }
    });
  }

  function startEditTopic(id) {
    var topic = state.topics.find(function (t) {
      return t._id === id;
    });
    if (!topic) return;
    var form = document.querySelector('[data-topic-form]');
    if (!form) return;

    form.querySelector('input[name="id"]').value = topic._id;
    form.querySelector('input[name="name"]').value = topic.name || '';
    form.querySelector('input[name="slug"]').value = topic.slug || '';
    form.querySelector('input[name="order"]').value = topic.order || 0;
    form.querySelector('textarea[name="description"]').value = topic.description || '';
    var subjectSelect = form.querySelector('select[name="subject"]');
    if (subjectSelect) subjectSelect.disabled = true;

    state.editingTopicId = topic._id;
    var submit = form.querySelector('[data-topic-submit]');
    var cancel = form.querySelector('[data-topic-cancel]');
    if (submit) submit.textContent = 'Save changes';
    if (cancel) cancel.classList.remove('is-hidden');

    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function deleteTopic(id) {
    if (
      !window.confirm(
        'Delete this topic? Questions attached to it will still exist but the topic will be hidden.'
      )
    )
      return;
    try {
      await adminFetch('DELETE', '/api/topics/' + encodeURIComponent(id));
      await loadTopics();
    } catch (err) {
      window.alert('Could not delete: ' + (err.message || 'unknown error'));
    }
  }

  async function restoreTopic(id) {
    try {
      await adminFetch('PUT', '/api/topics/' + encodeURIComponent(id), { isActive: true });
      await loadTopics();
    } catch (err) {
      window.MedPrep.toast.error('Could not restore: ' + (err.message || 'unknown error'));
    }
  }

  // ---------- data loading ----------

  async function loadSubjects() {
    try {
      var data = await adminFetch('GET', '/api/subjects?includeInactive=1');
      state.subjects = Array.isArray(data) ? data : [];
      renderSubjects();
    } catch (err) {
      if (err.message === 'UNAUTHORIZED') return;
      var list = document.querySelector('[data-subjects-list]');
      if (list) {
        list.innerHTML =
          '<li class="admin-list__empty">Could not load subjects: ' +
          escapeHtml(err.message) +
          '</li>';
      }
    }
  }

  async function loadTopics() {
    try {
      var data = await adminFetch('GET', '/api/topics?includeInactive=1&limit=200');
      state.topics = Array.isArray(data) ? data : [];
      renderTopics();
    } catch (err) {
      if (err.message === 'UNAUTHORIZED') return;
      var list = document.querySelector('[data-topics-list]');
      if (list) {
        list.innerHTML =
          '<li class="admin-list__empty">Could not load topics: ' +
          escapeHtml(err.message) +
          '</li>';
      }
    }
  }

  async function loadAll() {
    await loadSubjects();
    populateSubjectSelect();
    await loadTopics();
  }

  // ---------- list actions (event delegation) ----------

  function wireListActions() {
    var subjectList = document.querySelector('[data-subjects-list]');
    if (subjectList) {
      subjectList.addEventListener('click', function (e) {
        var editBtn = e.target.closest('[data-edit-subject]');
        if (editBtn) return startEditSubject(editBtn.getAttribute('data-edit-subject'));
        var delBtn = e.target.closest('[data-delete-subject]');
        if (delBtn) return deleteSubject(delBtn.getAttribute('data-delete-subject'));
        var restoreBtn = e.target.closest('[data-restore-subject]');
        if (restoreBtn) return restoreSubject(restoreBtn.getAttribute('data-restore-subject'));
      });
    }

    var topicList = document.querySelector('[data-topics-list]');
    if (topicList) {
      topicList.addEventListener('click', function (e) {
        var editBtn = e.target.closest('[data-edit-topic]');
        if (editBtn) return startEditTopic(editBtn.getAttribute('data-edit-topic'));
        var delBtn = e.target.closest('[data-delete-topic]');
        if (delBtn) return deleteTopic(delBtn.getAttribute('data-delete-topic'));
        var restoreBtn = e.target.closest('[data-restore-topic]');
        if (restoreBtn) return restoreTopic(restoreBtn.getAttribute('data-restore-topic'));
      });
    }
  }

  // ---------- boot ----------

  async function boot() {
    wireAuthForm();
    wireLogout();
    wireSubjectForm();
    wireTopicForm();
    wireListActions();

    var key = getKey();
    if (!key) {
      showAuthGate();
      return;
    }

    // Verify stored key silently
    try {
      var res = await fetch('/api/admin/verify', { headers: { 'X-Admin-Key': key } });
      if (!res.ok) {
        clearKey();
        showAuthGate();
        return;
      }
    } catch {
      showAuthGate();
      return;
    }

    // Key is valid — show main view, then load
    showAdminMain();
    try {
      await loadAll();
    } catch (err) {
      console.error('[admin] loadAll failed:', err);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

