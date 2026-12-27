(function () {
  'use strict';

  const openBtn = document.getElementById('open-flex-btn');
  const clearBtn = document.getElementById('clear-data-btn');
  const statusMsg = document.getElementById('status-msg');

  if (openBtn) {
    openBtn.addEventListener('click', () => {
      const targetUrl = 'https://flexstudent.nu.edu.pk/Student/StudentMarks#fmg-results';
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
        chrome.tabs.create({ url: targetUrl });
      } else {
        window.open(targetUrl, '_blank', 'noopener');
      }
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.clear(() => {
          statusMsg.textContent = 'Saved data cleared. Refresh Flex Marks page.';
        });
      } else {
        try {
          Object.keys(window.localStorage)
            .filter((k) => k.startsWith('fmg_state_'))
            .forEach((k) => window.localStorage.removeItem(k));
        } catch (_) {
          // ignore
        }
        statusMsg.textContent = 'Saved local data cleared.';
      }
    });
  }
})();
