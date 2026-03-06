let observer = null;

function init() {
    // Start observing the DOM for Gmail compose windows
    observer = new MutationObserver(handleMutations);
    observer.observe(document.body, { childList: true, subtree: true });
}

function handleMutations(mutations) {
    for (const mutation of mutations) {
        for (const node of Array.from(mutation.addedNodes)) {
            if (node.nodeType === Node.ELEMENT_NODE) {
                // Look for the toolbar at the bottom of the compose window.
                // We will look for the tr containing the send button, specifically 'gU Up'

                const toolbars = node.querySelectorAll ? node.querySelectorAll('.gU.Up') : [];
                if (node.matches && node.matches('.gU.Up')) toolbars.push(node);

                toolbars.forEach(injectButton);
            }
        }
    }
}

function injectButton(toolbar) {
    // Check if button is already injected in this toolbar
    if (toolbar.querySelector('.gemini-pl-btn')) return;

    // Create the button
    const btn = document.createElement('div');
    btn.className = 'gemini-pl-btn';
    btn.title = 'Napisz to z Gmail AI Respond';

    // Icon and text
    btn.innerHTML = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M10 9V5L3 12L10 19V14.9C15 14.9 18.5 16.5 21 20C20 15 17 10 10 9Z" fill="#1a73e8"/>
      <path d="M19 4L20 7L23 8L20 9L19 12L18 9L15 8L18 7L19 4Z" fill="#1a73e8"/>
    </svg>
  `;

    // Find the compose body early
    const composeWindow = toolbar.closest('.M9') || toolbar.closest('div[role="dialog"]');

    btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
    });

    btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleOverlay(btn, composeWindow);
    });

    // Inject next to the first block in the toolbar (usually the send button container)
    const sendButtonContainer = toolbar.querySelector('.J-J5-Ji.btA');
    if (sendButtonContainer) {
        sendButtonContainer.parentNode.insertBefore(btn, sendButtonContainer.nextSibling);
    } else {
        // Fallback if structure is slightly different
        toolbar.appendChild(btn);
    }
}

function toggleOverlay(anchorElement, composeWindow) {
    let existingOverlay = document.querySelector('.gemini-pl-overlay');

    if (existingOverlay) {
        existingOverlay.remove();
    }

    const overlay = document.createElement('div');
    overlay.className = 'gemini-pl-overlay';

    overlay.innerHTML = `
    <div class="gemini-pl-overlay-header">
      <span>Gmail AI Respond</span>
      <span class="gemini-pl-overlay-close">&times;</span>
    </div>
    <textarea class="gemini-pl-input" placeholder="Szkic odpowiedzi, np. niestety nie dam rady wziąć udziału..."></textarea>
    <div class="gemini-pl-error"></div>
    <div class="gemini-pl-actions">
      <button class="gemini-pl-btn-secondary">Anuluj</button>
      <button class="gemini-pl-btn-primary">
        <span class="gemini-pl-spinner"></span>
        Generuj
      </button>
    </div>
  `;

    document.body.appendChild(overlay);

    // Positioning
    const rect = anchorElement.getBoundingClientRect();

    // Calculate top position keeping the overlay visible
    let topPos = rect.top - overlay.offsetHeight - 10;
    if (topPos < 0) {
        topPos = rect.bottom + 10;
    }
    overlay.style.top = `${topPos}px`;
    overlay.style.left = `${rect.left}px`;

    // Focus textarea
    const textarea = overlay.querySelector('.gemini-pl-input');
    textarea.focus();

    // Events
    overlay.querySelector('.gemini-pl-overlay-close').addEventListener('click', () => overlay.remove());
    overlay.querySelector('.gemini-pl-btn-secondary').addEventListener('click', () => overlay.remove());

    const generateBtn = overlay.querySelector('.gemini-pl-btn-primary');
    const errorMsg = overlay.querySelector('.gemini-pl-error');

    generateBtn.addEventListener('click', async () => {
        const prompt = textarea.value.trim();
        if (!prompt) return;

        // Try to extract context and sender name from the email we're replying to
        let contextText = '';
        let senderName = '';
        if (composeWindow) {
            // Extract context
            const replyContent = composeWindow.querySelector('.gmail_quote');
            if (replyContent) {
                contextText = replyContent.innerText || replyContent.textContent;
            }

            // Extract sender name from the reply header title or the "To" field
            const toField = composeWindow.querySelector('span[email]');
            if (toField) {
                senderName = toField.textContent.trim();
                if (senderName === toField.getAttribute('email')) {
                    senderName = senderName.split('@')[0];
                }
            } else {
                // Fallback: look at the title of the compose window (often "Reply to [Name]")
                const titleBar = composeWindow.querySelector('.aYF');
                if (titleBar && titleBar.textContent) {
                    senderName = titleBar.textContent.replace('Odpowiedz do: ', '').replace('Reply to: ', '').trim();
                }
            }
        }

        generateBtn.classList.add('gemini-pl-loading');
        generateBtn.disabled = true;
        errorMsg.style.display = 'none';

        try {
            const result = await generateFromBackground(prompt, contextText, senderName);
            if (result.error) {
                throw new Error(result.error);
            }
            insertIntoCompose(composeWindow, result.text);
            overlay.remove();
        } catch (err) {
            errorMsg.textContent = err.message;
            errorMsg.style.display = 'block';
        } finally {
            generateBtn.classList.remove('gemini-pl-loading');
            generateBtn.disabled = false;
        }
    });
}

function generateFromBackground(prompt, context, senderName) {
    return new Promise((resolve) => {
        try {
            chrome.runtime.sendMessage({ action: 'generate_text', prompt, context, senderName }, (response) => {
                if (chrome.runtime.lastError) {
                    // Usually "Extension context invalidated" which happens when the extension updates
                    resolve({ error: 'Błąd połączenia z rozszerzeniem. Proszę odświeżyć stronę Gmaila (F5).' });
                    return;
                }
                resolve(response || { error: 'Brak odpowiedzi od tła (Background script).' });
            });
        } catch (e) {
            // Catch synchronous errors like 'Extension context invalidated.' thrown directly when calling sendMessage
            resolve({ error: 'Błąd: Rozszerzenie zostało zaktualizowane. Proszę odświeżyć stronę Gmaila (F5), aby kontynuować.' });
        }
    });
}

function insertIntoCompose(composeWindow, text) {
    if (!composeWindow) return;
    const messageBody = composeWindow.querySelector('div[role="textbox"][aria-label="Message Body"]') ||
        composeWindow.querySelector('.editable');
    if (messageBody) {
        // Escape HTML tags from AI so it doesn't break rendering (e.g. if AI outputs `<brand24>`)
        const escapedText = text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        // Format text nicely with HTML breaks if needed
        const formattedText = escapedText.replace(/\\n/g, '<br>').replace(/\n/g, '<br>');

        // Check if body is empty or has content. Keep existing signature if present.
        if (messageBody.innerHTML === '<br>' || messageBody.innerHTML === '') {
            messageBody.innerHTML = formattedText;
        } else {
            // Find existing text and replace it, or prepend to signature
            const selectionArea = composeWindow.querySelector('.gmail_signature');

            // Critical fix: ensure selectionArea is actually a direct child of messageBody
            if (selectionArea && selectionArea.parentNode === messageBody) {
                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = formattedText + '<br><br>';
                messageBody.insertBefore(tempDiv, selectionArea);
            } else {
                // Fallback: just prepend the text at the top
                messageBody.innerHTML = formattedText + '<br><br>' + messageBody.innerHTML;
            }
        }

        // Simulate input event to trigger Gmail's auto-save/draft mechanisms
        messageBody.dispatchEvent(new Event('input', { bubbles: true }));
    }
}

// Ensure the observer runs
init();
