document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const segmentBtns = document.querySelectorAll('.segment-btn');
    const suggestionChips = document.querySelectorAll('.suggestion-chip');
    const searchInput = document.querySelector('.search-input');
    const cyanBtn = document.querySelector('.cyan-circle-btn');
    const homeView = document.getElementById('home-view');
    const incognitoHomeView = document.getElementById('incognito-home-view');
    const chatView = document.getElementById('chat-view');
    const mainContent = document.querySelector('.main-content');
    
    // Header Elements
    const uiAvatar = document.getElementById('ui-avatar');
    const incognitoStatusIcon = document.getElementById('incognito-status-icon');
    const suggestionsRow = document.getElementById('suggestions-row');
    
    // Model Selection UI Elements
    const modelToggleBtn = document.getElementById('model-toggle');
    const modelDropdown = document.getElementById('model-dropdown');
    const modelOptions = document.querySelectorAll('.model-option');
    const currentModelLabel = document.getElementById('current-model-label');
    
    // Media Upload Elements
    const mediaUploadBtn = document.getElementById('media-upload-btn');
    const mediaUploadInput = document.getElementById('media-upload');
    const mediaPreviewContainer = document.getElementById('media-preview-container');
    const mediaPreviewImg = document.getElementById('media-preview-img');
    const mediaClearBtn = document.getElementById('media-clear-btn');
    
    // PDF RAG Upload Elements
    const pdfUploadBtn = document.getElementById('pdf-upload-btn');
    const pdfUploadInput = document.getElementById('pdf-upload');
    
    // Web Crawling Elements
    const webCrawlBtn = document.getElementById('web-crawl-btn');
    
    // Microphone UI Element
    const micBtn = document.querySelector('.ph-microphone').parentElement;

    // Globals
    let currentModel = 'gemini-2.5-flash';
    const API_KEY = 'AIzaSyCGKMh7QqQuJWoqgY1MEFb7AHysUdBtGKM';
    let isIncognito = false;
    
    // Local Memory Array handling
    let conversationHistory = [];
    let savedStandardHistory = []; // To preserve standard history while incognito
    let currentMediaBase64 = null;
    let currentMediaMimeType = null;

    // Media Upload Logic
    mediaUploadBtn.addEventListener('click', () => {
        mediaUploadInput.click();
    });

    mediaUploadInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        currentMediaMimeType = file.type;
        
        const reader = new FileReader();
        reader.onload = function(event) {
            const dataUrl = event.target.result;
            currentMediaBase64 = dataUrl.split(',')[1];
            mediaPreviewImg.src = dataUrl;
            mediaPreviewContainer.classList.remove('hidden');
        };
        reader.readAsDataURL(file);
    });
    
    mediaClearBtn.addEventListener('click', () => {
        clearMediaSelection();
    });
    
    function clearMediaSelection() {
        currentMediaBase64 = null;
        currentMediaMimeType = null;
        mediaUploadInput.value = '';
        mediaPreviewImg.src = '';
        mediaPreviewContainer.classList.add('hidden');
    }

    // PDF RAG Upload Logic
    pdfUploadBtn.addEventListener('click', () => {
        pdfUploadInput.click();
    });
    
    pdfUploadInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        // Visual updates
        homeView.classList.add('hidden');
        chatView.classList.remove('hidden');
        
        const loadingMsg = appendMessage('loading', 'ai');
        appendMessage(`Uploading & Reading **${file.name}**...`, 'user', false, null);
        
        const formData = new FormData();
        formData.append('file', file);
        
        try {
            const response = await fetch('http://127.0.0.1:5000/api/upload_pdf', {
                method: 'POST',
                body: formData
            });
            
            const data = await response.json();
            loadingMsg.remove();
            
            if (response.ok) {
                appendMessage(`✅ PDF read successfully! (${data.message})\nYou can now ask me questions about the document!`, 'ai');
            } else {
                appendMessage(`❌ Error parsing PDF: ${data.error}`, 'ai');
            }
        } catch (error) {
            loadingMsg.remove();
            appendMessage(`Connection Error: Could not reach the local python server. Is it running?`, 'ai');
        }
        
        pdfUploadInput.value = ''; // Reset
    });

    // Web Crawling Logic
    webCrawlBtn.addEventListener('click', async () => {
        const url = prompt("Enter the website URL you want the AI to read (e.g., https://example.com):");
        if (!url) return;

        // Visual updates
        homeView.classList.add('hidden');
        chatView.classList.remove('hidden');
        
        const loadingMsg = appendMessage('loading', 'ai');
        appendMessage(`Reading website content from: **${url}**...`, 'user', false, null);

        try {
            const response = await fetch('http://127.0.0.1:5000/api/crawl', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: url })
            });
            
            const data = await response.json();
            loadingMsg.remove();
            
            if (response.ok) {
                appendMessage(`✅ Finished reading the website! (${data.length} characters extracted)\nI now have this information in my memory. What would you like to know about it?`, 'ai');
            } else {
                appendMessage(`❌ Error reading website: ${data.error}`, 'ai');
            }
        } catch (error) {
            loadingMsg.remove();
            appendMessage(`Connection Error: Could not reach the local python server. Is it running?`, 'ai');
        }
    });

    // AccountBrief AI Logic
    const accountbriefBtn = document.getElementById('accountbrief-btn');
    
    async function triggerAccountBrief() {
        const company = prompt("Enter a company name or domain (e.g., Google, tesla.com, Microsoft):");
        if (!company) return;

        homeView.classList.add('hidden');
        incognitoHomeView.classList.add('hidden');
        chatView.classList.remove('hidden');

        appendMessage(`Generate AccountBrief for: **${company}**`, 'user');
        const loadingMsg = appendMessage('loading', 'ai');

        try {
            const response = await fetch('http://127.0.0.1:5000/api/accountbrief', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ company: company })
            });
            
            const data = await response.json();
            loadingMsg.remove();
            
            if (response.ok) {
                appendMessage(data.brief, 'ai', true, null, true); // true = rich format
            } else {
                appendMessage(`❌ AccountBrief Error: ${data.error}`, 'ai');
            }
        } catch (error) {
            loadingMsg.remove();
            appendMessage(`Connection Error: Could not reach the backend. Is server.py running?`, 'ai');
        }
    }
    
    accountbriefBtn.addEventListener('click', triggerAccountBrief);

    // Models Modal Logic
    const modelsModal = document.getElementById('models-modal');
    const modelsBackdrop = document.getElementById('models-backdrop');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const modelListItems = document.querySelectorAll('.model-list-item');
    const modelCard = document.querySelector('.model-card');

    function openModelsModal() {
        modelsBackdrop.classList.remove('hidden');
        modelsModal.classList.remove('hidden');
    }

    function closeModelsModal() {
        modelsBackdrop.classList.add('hidden');
        modelsModal.classList.add('hidden');
    }

    modelToggleBtn.addEventListener('click', openModelsModal);
    closeModalBtn.addEventListener('click', closeModelsModal);
    modelsBackdrop.addEventListener('click', closeModelsModal);

    function updateActiveModel(label) {
        currentModelLabel.innerText = label;
        closeModelsModal();
    }

    modelCard.addEventListener('click', () => {
        modelListItems.forEach(i => i.classList.remove('active'));
        modelCard.classList.add('active');
        modelCard.querySelector('i').style.visibility = 'visible';
        updateActiveModel('Best');
    });

    modelListItems.forEach(item => {
        item.addEventListener('click', () => {
            modelListItems.forEach(i => i.classList.remove('active'));
            modelCard.classList.remove('active');
            modelCard.querySelector('i').style.visibility = 'hidden';
            
            item.classList.add('active');
            updateActiveModel(item.getAttribute('data-label'));
        });
    });

    // Handle segment control
    segmentBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            segmentBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            if(btn.id === 'incognito-btn') {
                isIncognito = true;
                savedStandardHistory = [...conversationHistory];
                conversationHistory = [];
                chatView.innerHTML = '';
                chatView.classList.add('hidden');
                homeView.classList.add('hidden');
                incognitoHomeView.classList.remove('hidden');
                document.body.style.backgroundColor = '#0a0a0a';
                
                uiAvatar.innerHTML = '<i class="ph ph-detective"></i>';
                uiAvatar.style.backgroundColor = 'transparent';
                incognitoStatusIcon.innerHTML = '<i class="ph ph-detective"></i>';
                
                suggestionsRow.innerHTML = `
                    <button class="suggestion-chip"><i class="ph ph-currency-dollar"></i> <span class="chip-text">Finance</span></button>
                    <button class="suggestion-chip"><i class="ph ph-scales"></i> <span class="chip-text">Compare</span></button>
                    <button class="suggestion-chip"><i class="ph ph-baby"></i> <span class="chip-text">Parenting</span></button>
                `;
                attachSuggestionListeners();
            } else if(btn.id === 'standard-btn') {
                isIncognito = false;
                conversationHistory = [...savedStandardHistory];
                chatView.innerHTML = '';
                incognitoHomeView.classList.add('hidden');
                document.body.style.backgroundColor = 'var(--bg-color)';
                
                uiAvatar.innerHTML = 'A';
                uiAvatar.style.backgroundColor = '';
                incognitoStatusIcon.innerHTML = '<i class="ph ph-info"></i>';
                
                suggestionsRow.innerHTML = `
                    <button class="suggestion-chip"><i class="ph ph-map-trifold"></i> <span class="chip-text">Make a plan</span></button>
                    <button class="suggestion-chip"><i class="ph ph-heart"></i> <span class="chip-text">Health</span></button>
                    <button class="suggestion-chip"><i class="ph ph-wrench"></i> <span class="chip-text">Troubleshoot</span></button>
                    <button class="suggestion-chip" id="accountbrief-chip"><i class="ph ph-buildings"></i> <span class="chip-text">AccountBrief</span></button>
                `;
                attachSuggestionListeners();

                if (conversationHistory.length > 0) {
                    homeView.classList.add('hidden');
                    chatView.classList.remove('hidden');
                    loadMemory();
                } else {
                    chatView.classList.add('hidden');
                    homeView.classList.remove('hidden');
                }
            }
        });
    });

    function attachSuggestionListeners() {
        const newChips = suggestionsRow.querySelectorAll('.suggestion-chip');
        newChips.forEach(chip => {
            chip.addEventListener('click', () => {
                const text = chip.querySelector('.chip-text').innerText.trim();
                if (text === 'AccountBrief') {
                    triggerAccountBrief();
                } else {
                    searchInput.value = text;
                    handleSendMessage(); 
                }
            });
        });
    }
    attachSuggestionListeners();

    // Suggestion chip listeners are now handled via attachSuggestionListeners() dynamically

    // Handle Cyan Action Button
    cyanBtn.addEventListener('click', () => {
        cyanBtn.style.transform = 'scale(0.9)';
        setTimeout(() => {
            cyanBtn.style.transform = '';
        }, 150);
        if (searchInput.value.trim() !== '' || currentMediaBase64) {
            handleSendMessage();
        }
    });

    // Handle Enter Key
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            handleSendMessage();
        }
    });

    // Markdown Formatting Helper
    function formatMarkdown(text) {
        let html = text;
        
        // Tables (Special handling for simple pipes)
        if (html.includes('|')) {
            const lines = html.split('\n');
            let inTable = false;
            let tableHtml = '<div class="brief-table-container"><table class="brief-table">';
            const processedLines = [];
            
            for (let line of lines) {
                if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
                    if (!inTable) {
                        inTable = true;
                    }
                    const cells = line.split('|').filter(c => c.trim() !== '' || line.indexOf('|') === line.lastIndexOf('|'));
                    // Skip separator lines like |---|---|
                    if (line.includes('---')) continue;
                    
                    tableHtml += '<tr>';
                    cells.forEach((cell, idx) => {
                        const content = cell.trim().replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
                        tableHtml += `<td>${content}</td>`;
                    });
                    tableHtml += '</tr>';
                } else {
                    if (inTable) {
                        tableHtml += '</table></div>';
                        processedLines.push(tableHtml);
                        tableHtml = '<div class="brief-table-container"><table class="brief-table">';
                        inTable = false;
                    }
                    processedLines.push(line);
                }
            }
            if (inTable) {
                tableHtml += '</table></div>';
                processedLines.push(tableHtml);
            }
            html = processedLines.join('\n');
        }

        // Headers: ## -> h3, # -> h2
        html = html.replace(/^### (.*$)/gm, '<h4 class="brief-h4">$1</h4>');
        html = html.replace(/^## (.*$)/gm, '<h3 class="brief-h3">$1</h3>');
        html = html.replace(/^# (.*$)/gm, '<h2 class="brief-h2">$1</h2>'); 
        
        // Bold
        html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        // Horizontal rules
        html = html.replace(/^---$/gm, '<hr class="brief-hr">');
        // Bullet points
        html = html.replace(/^- (.*$)/gm, '<div class="brief-bullet">• $1</div>');
        // [AI-GENERATED] tags
        html = html.replace(/\[AI-GENERATED\]/g, '<span class="tag-ai">AI-GENERATED</span>');
        // [DATA MISSING] tags
        html = html.replace(/\[DATA MISSING\]/g, '<span class="tag-missing">DATA MISSING</span>');
        // Numbered lists
        html = html.replace(/^(\d+)\. (.*$)/gm, '<div class="brief-bullet"><strong>$1.</strong> $2</div>');
        // Line breaks
        html = html.replace(/\n/g, '<br>');
        return html;
    }

    // Message Rendering Logic
    function appendMessage(text, sender, isNew = true, imgSrc = null, richFormat = false) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `message ${sender}`;
        if (richFormat) msgDiv.classList.add('rich-brief');
        
        let contentHtml = '';
        if (imgSrc) {
            contentHtml += `<img src="${imgSrc}" style="max-width: 100%; border-radius: 8px; margin-bottom: 8px;" />`;
        }
        
        if (sender === 'ai' && text === 'loading') {
            contentHtml += `
                <div class="loading-dots">
                    <div class="dot"></div>
                    <div class="dot"></div>
                    <div class="dot"></div>
                </div>
            `;
        } else if (richFormat) {
            contentHtml += formatMarkdown(text);
        } else {
            const formattedText = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
            contentHtml += formattedText.replace(/\n/g, '<br>');
        }
        
        msgDiv.innerHTML = contentHtml;
        chatView.appendChild(msgDiv);
        mainContent.scrollTop = mainContent.scrollHeight;
        return msgDiv;
    }

    // Server-Bound Chat Fetch
    async function handleSendMessage() {
        const text = searchInput.value.trim();
        if (!text && !currentMediaBase64) return;

        homeView.classList.add('hidden');
        chatView.classList.remove('hidden');
        searchInput.value = '';

        let sentImgSrc = null;
        if (currentMediaBase64) {
            sentImgSrc = `data:${currentMediaMimeType};base64,${currentMediaBase64}`;
        }

        appendMessage(text, 'user', true, sentImgSrc);
        clearMediaSelection();

        const loadingMsg = appendMessage('loading', 'ai');

        try {
            const ENDPOINT = `http://127.0.0.1:5000/api/chat`;
            
            const response = await fetch(ENDPOINT, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    message: text
                })
            });

            const data = await response.json();
            
            loadingMsg.remove();
            
            if (response.ok) {
                appendMessage(data.response, 'ai');
            } else {
                appendMessage(`Error: ${data.error || 'Failed to process on background server.'}`, 'ai');
            }
        } catch (error) {
            loadingMsg.remove();
            appendMessage(`Connection Error: Could not reach Python Backend. Please ensure 'python server.py' is actively running locally!`, 'ai');
        }
    }
});
