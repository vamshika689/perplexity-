import os
import requests
import json
from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
from PyPDF2 import PdfReader
from bs4 import BeautifulSoup

load_dotenv()

app = Flask(__name__, static_folder='.', static_url_path='')
CORS(app)

# Gemini configuration
api_key = os.environ.get("GEMINI_API_KEY")
model_name = "gemini-2.5-flash"

# Global memory for PDF and Web content
pdf_context = ""
web_context = ""

def get_pdf_text(pdf_file):
    text = ""
    try:
        pdf_reader = PdfReader(pdf_file)
        for page in pdf_reader.pages:
            content = page.extract_text()
            if content:
                text += content + "\n"
    except Exception as e:
        print(f"Error reading PDF: {e}")
    return text

def crawl_url(url):
    """Fetches a URL and extracts clean text using BeautifulSoup."""
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
    response = requests.get(url, headers=headers, timeout=15)
    response.raise_for_status()
    
    soup = BeautifulSoup(response.text, 'lxml')
    
    # Remove script, style, nav, footer, header tags
    for tag in soup(['script', 'style', 'nav', 'footer', 'header', 'iframe', 'noscript']):
        tag.decompose()
    
    # Extract clean text
    text = soup.get_text(separator='\n', strip=True)
    
    # Clean up excessive blank lines
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    clean_text = '\n'.join(lines)
    
    return clean_text

@app.route('/')
def serve_index():
    return app.send_static_file('index.html')

@app.route('/api/upload_pdf', methods=['POST'])
def upload_pdf():
    global pdf_context, web_context
    if 'file' not in request.files:
        return jsonify({"error": "No file part"}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No selected file"}), 400
        
    try:
        pdf_context = get_pdf_text(file)
        web_context = ""
        return jsonify({"message": f"Successfully read PDF ({len(pdf_context)} characters)."})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/crawl', methods=['POST'])
def crawl():
    global web_context, pdf_context
    data = request.json
    url = data.get('url', '')
    
    if not url:
        return jsonify({"error": "URL is required."}), 400
    
    # Auto-prefix https if missing
    if not url.startswith('http'):
        url = 'https://' + url
        
    try:
        web_context = crawl_url(url)
        pdf_context = ""
        return jsonify({
            "message": f"Successfully crawled {url}.",
            "length": len(web_context)
        })
    except Exception as e:
        return jsonify({"error": f"Failed to read website: {str(e)}"}), 500

@app.route('/api/chat', methods=['POST'])
def chat():
    global pdf_context, web_context
    data = request.json
    user_message = data.get('message', '')
    
    if not user_message:
        return jsonify({"error": "Message cannot be empty."}), 400
        
    try:
        active_context = pdf_context or web_context
        
        if active_context:
            prompt_text = f"Context:\n{active_context}\n\nUser Question: {user_message}\n\nPlease answer based on the context provided above."
        else:
            prompt_text = user_message
            
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        headers = {'Content-Type': 'application/json'}
        payload = {
            "contents": [{
                "parts": [{"text": prompt_text}]
            }]
        }
        
        response = requests.post(url, headers=headers, data=json.dumps(payload))
        resp_data = response.json()
        
        if response.status_code == 200 and 'candidates' in resp_data:
            bot_reply = resp_data['candidates'][0]['content']['parts'][0]['text']
            return jsonify({"response": bot_reply})
        else:
            error_msg = resp_data.get('error', {}).get('message', 'Unknown AI Error')
            return jsonify({"error": f"AI Error: {error_msg}"}), 500
            
    except Exception as e:
        return jsonify({"error": f"Server Error: {str(e)}"}), 500

@app.route('/api/accountbrief', methods=['POST'])
def accountbrief():
    data = request.json
    company = data.get('company', '')
    
    if not company:
        return jsonify({"error": "Company name or domain is required."}), 400
    
    # Determine domain from input
    domain = company.strip()
    if not domain.startswith('http'):
        if '.' in domain:
            domain = 'https://' + domain
        else:
            domain = f'https://www.{domain.lower().replace(" ", "")}.com'
    
    # Phase 1: Crawl the company website
    company_snapshot = ""
    try:
        raw_text = str(crawl_url(domain))
        company_snapshot = raw_text[:8000] if len(raw_text) > 8000 else raw_text
    except Exception as e:
        company_snapshot = f"[DATA MISSING] Could not access {domain}: {str(e)}"
    
    # Phase 2: Fetch recent news via Google News RSS
    news_text = ""
    try:
        search_term = company.replace(' ', '+')
        news_url = f"https://news.google.com/rss/search?q={search_term}+when:90d&hl=en-US&gl=US&ceid=US:en"
        news_headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        news_resp = requests.get(news_url, headers=news_headers, timeout=10)
        if news_resp.status_code == 200:
            news_soup = BeautifulSoup(news_resp.text, 'lxml-xml')
            items = news_soup.find_all('item', limit=5)
            if items:
                for i, item in enumerate(items, 1):
                    title = item.find('title').text if item.find('title') else 'No title'
                    pub_date = item.find('pubDate').text if item.find('pubDate') else 'Unknown date'
                    source = item.find('source').text if item.find('source') else 'Unknown source'
                    news_text += f"{i}. {title} ({source}, {pub_date})\n"
            else:
                news_text = "[DATA MISSING] No recent news articles found in last 90 days."
        else:
            news_text = "[DATA MISSING] Could not fetch news feed."
    except Exception as e:
        news_text = f"[DATA MISSING] News fetch failed: {str(e)}"
    
    # Phase 3: Send everything to Gemini for structured brief generation
    prompt = f"""You are AccountBrief AI — a premium sales intelligence assistant. 

TASK:
Produce a professional, boardroom-ready sales brief based on the provided company data.

=== DATA SOURCE: {domain} ===
{company_snapshot}

=== RECENT NEWS ===
{news_text}

OUTPUT FORMAT RULES:
1. THE COMPANY SNAPSHOT MUST BE A MARKDOWN TABLE.
2. Label AI-inferred data with [AI-GENERATED].
3. Flag missing data with [DATA MISSING].
4. Maintain a scannable, high-density information layout.

# 📊 ACCOUNTBRIEF: [Full Company Name]
**Generated:** [Today's Date] | **Source:** AccountBrief AI

---

## 🏢 Company Snapshot
| Category | Value |
| :--- | :--- |
| **Official Name** | [Full Name] |
| **Domain** | {domain} |
| **Core Industry** | [Industry] |
| **Headquarters** | [City, Country] |
| **Year Founded** | [Year] |
| **Estimated Size** | [Size] |
| **Stock Ticker** | [Ticker or Private] |

**Strategic Overview:** [Provide a 3-sentence summary of their primary business model and value proposition. Label as [AI-GENERATED].]

---

## 📰 Market Pulse (Last 90 Days)
[List news headlines with dates. If none, write [DATA MISSING].]

---

## 🎯 High-Value Talk Tracks
1. [AI-GENERATED] [Specific opener based on recent news or snapshot]
2. [AI-GENERATED] [Industry-specific pain point hook]
3. [AI-GENERATED] [Competitive bridge opener]

---

## 💡 Strategic Insights
- [AI-GENERATED] [Strategic bullet about potential partnership area]
- [AI-GENERATED] [Growth observation based on data]
- [AI-GENERATED] [Risk or challenge they might be facing]

---
⚠️ **Verified Data Only.** All AI-generated inferences are clearly tagged.
"""
    
    try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        headers = {'Content-Type': 'application/json'}
        payload = {
            "contents": [{
                "parts": [{"text": prompt}]
            }]
        }
        
        response = requests.post(url, headers=headers, data=json.dumps(payload))
        resp_data = response.json()
        
        if response.status_code == 200 and 'candidates' in resp_data:
            brief = resp_data['candidates'][0]['content']['parts'][0]['text']
            return jsonify({"brief": brief})
        else:
            error_msg = resp_data.get('error', {}).get('message', 'Unknown AI Error')
            return jsonify({"error": f"AI Error: {error_msg}"}), 500
            
    except Exception as e:
        return jsonify({"error": f"Server Error: {str(e)}"}), 500

if __name__ == '__main__':
    print("===================================")
    print("  Vamshika's AI Backend is LIVE!")
    print("  http://localhost:5000")
    print("===================================")
    app.run(host='127.0.0.1', port=5000, debug=True)

