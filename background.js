chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'generate_text') {
        handleGenerateText(request.prompt, request.context, request.senderName)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ error: error.message }));
        return true; // Indicates we will respond asynchronously
    }
});

async function handleGenerateText(userPrompt, emailContext, senderName) {
    const data = await chrome.storage.local.get(['geminiApiKey', 'geminiUserName', 'geminiStyleInstruction']);
    const apiKey = data.geminiApiKey;
    const userName = data.geminiUserName || '';
    const styleInstruction = data.geminiStyleInstruction || '';

    if (!apiKey) {
        throw new Error('Brak klucza API. Skonfiguruj rozszerzenie klikając w jego ikonę.');
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    let promptParts = [
        {
            text: `Jesteś zaawansowanym asystentem, który przekształca krótkie, luźne notatki lub szkice użytkownika w pełne, profesjonalne, uprzejme i naturalne wiadomości e-mail. 
UWAGA: Zawsze odpowiadaj i generuj treść e-maila w dokładnie w tym samym języku, w którym użytkownik napisał swój szkic! Jeśli użytkownik pisze szkic po polsku - wygeneruj maila po polsku. Jeśli po angielsku - po angielsku, itd.` }
    ];

    if (styleInstruction) {
        promptParts.push({ text: `\n\nInstrukcje dotyczące tonu/stylu wiadomości od użytkownika:\n"${styleInstruction}"` });
    }

    if (userName) {
        promptParts.push({ text: `\n\nWAŻNA INSTRUKCJA DOTYCZĄCA NADAWCY: Nadawcą tej wiadomości jesteś ty, pod asymilowanym imieniem i nazwiskiem: ${userName}. Zakończ e-mail podpisem zawierającym to imię i nazwisko (np. "Pozdrawiam, ${userName}").` });
    } else {
        promptParts.push({ text: `\n\nWAŻNA INSTRUKCJA DOTYCZĄCA NADAWCY: Nie dodawaj żadnych zastępczych podpisów z nawiasami (np. "[Twoje Imię]", "[Your name]"). Jeśli nie podano imienia nadawcy, zakończ po prostu zwrotem typu "Pozdrawiam" i niczym więcej.` });
    }

    if (senderName) {
        promptParts.push({ text: `\n\nWAŻNA INSTRUKCJA DOTYCZĄCA ODBIORCY: Odbiorcą tej wiadomości jest: ${senderName}. Rozpocznij maila od naturalnego powitania tej osoby, używając TYLKO jej pierwszego imienia (bez nazwiska ani pełnej formy), w języku zgodnym z językiem odpowiedzi (np. "Cześć ${senderName.split(' ')[0]},", "Hi ${senderName.split(' ')[0]},", "Witaj ${senderName.split(' ')[0]},").` });
    } else {
        promptParts.push({ text: `\n\nWAŻNA INSTRUKCJA DOTYCZĄCA ODBIORCY: Jeśli nie znasz imienia odbiorcy, użyj ogólnego powitania (np. "Cześć,", "Dzień dobry,"). Kategorycznie zabrania się używania jakichkolwiek nawiasów z miejscem na wpisanie danych (np. "[Imię odbiorcy]", "[Recipient name]").` });
    }

    if (emailContext && emailContext.trim().length > 0) {
        promptParts.push({ text: `\n\nOto kontekst (treść oryginalnej wiadomości e-mail, na którą odpowiada użytkownik):\n"""\n${emailContext}\n"""\nWeź ten kontekst pod uwagę podczas formułowania odpowiedzi, stosownie się do niego odnosząc, jeśli to konieczne.` });
    }

    promptParts.push({ text: `\n\nSzkic / główna myśl od użytkownika (co chce przekazać / draft odpowiedzi):\n"${userPrompt}"\n\nNa podstawie powyższych instrukcji, kontekstu oraz intencji wyrażonej w szkicu, zredaguj pełną, ustrukturyzowaną treść finalnej wiadomości e-mail. Zignoruj części takie jak "Temat:" czy "Treść:". Zwróć tylko czysty tekst gotowy do wklejenia. WAŻNE: Nie używaj absolutnie żadnego formatowania Markdown (np. **pogrubień**, *kursywy*, znaczków < > czy #). Zwróć surowy tekst.` });

    const requestBody = {
        contents: [
            {
                parts: promptParts
            }
        ],
        generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048,
        }
    };

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(`Błąd API: ${err.error?.message || response.statusText}`);
        }

        const result = await response.json();
        if (result.candidates && result.candidates.length > 0) {
            return { text: result.candidates[0].content.parts[0].text };
        } else {
            throw new Error('Pusta odpowiedź od modelu.');
        }
    } catch (error) {
        throw error;
    }
}
