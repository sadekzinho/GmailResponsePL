document.addEventListener('DOMContentLoaded', () => {
  const apiKeyInput = document.getElementById('apiKey');
  const userNameInput = document.getElementById('userName');
  const styleInstructionInput = document.getElementById('styleInstruction');
  const saveBtn = document.getElementById('saveBtn');
  const statusEl = document.getElementById('status');

  // Load saved key, name and style
  chrome.storage.local.get(['geminiApiKey', 'geminiUserName', 'geminiStyleInstruction'], (result) => {
    if (result.geminiApiKey) {
      apiKeyInput.value = result.geminiApiKey;
    }
    if (result.geminiUserName) {
      userNameInput.value = result.geminiUserName;
    }
    if (result.geminiStyleInstruction) {
      styleInstructionInput.value = result.geminiStyleInstruction;
    }
  });

  saveBtn.addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    const name = userNameInput.value.trim();
    const style = styleInstructionInput.value.trim();

    if (!key) {
      statusEl.textContent = 'Podaj klucz API!';
      statusEl.style.color = 'red';
      return;
    }

    chrome.storage.local.set({
      geminiApiKey: key,
      geminiUserName: name,
      geminiStyleInstruction: style
    }, () => {
      statusEl.textContent = 'Ustawienia zapisane!';
      statusEl.style.color = 'green';
      setTimeout(() => {
        statusEl.textContent = '';
      }, 2000);
    });
  });
});
