# 🛡️ Fake News Detector

An intelligent misinformation detection system that uses AI to analyze content credibility, identify bias, and provide fact-checking insights to combat fake news effectively.

![Project Status](https://img.shields.io/badge/Status-Active-brightgreen?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)
![Python](https://img.shields.io/badge/Python-3.9+-blue?style=flat-square)
![React](https://img.shields.io/badge/React-18.2+-61DAFB?style=flat-square)

---

## 🎯 Overview

**Fake News Detector** is a comprehensive AI/ML-powered application designed to help users identify misinformation and assess the credibility of articles and text content. Using Google's Gemini 2.5 Flash model, it provides detailed analysis including:

- 📊 **Credibility Scoring** - Assess content reliability
- ⚖️ **Bias Detection** - Identify potential biases in writing
- 🚨 **Emotional Triggers** - Detect sensationalism and manipulation
- ✅ **Fact-Checking** - Verify key claims in content
- 📈 **Source Reputation** - Evaluate source reliability
- 💡 **Personalized Recommendations** - Get actionable insights

---

## 🚀 Live Demo

🌐 **Frontend**: [https://fake-news-detector-rho.vercel.app](https://fake-news-detector-rho.vercel.app)

---

## 🏗️ Architecture

### Frontend
- **Framework**: React 18.2
- **Bundler**: Vite
- **Deployment**: Vercel
- **Features**: Real-time analysis, responsive UI, beautiful gradient design

### Backend
- **Framework**: FastAPI
- **Server**: Uvicorn with Nginx reverse proxy
- **Deployment**: Oracle Cloud Instance
- **AI Model**: Google Gemini 2.5 Flash
- **Cache**: In-memory caching with 24-hour duration

### Infrastructure
```
┌─────────────────────────────────┐
│  Frontend (Vercel - HTTPS)      │
│  https://fake-news-detector...  │
└────────────┬────────────────────┘
             │
             │ Reverse Proxy
             │ via Vercel Rewrites
             ▼
┌─────────────────────────────────┐
│  Nginx (Oracle Server)          │
│  Port: 80/443                   │
│  CORS Enabled                   │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│  FastAPI Backend (Uvicorn)      │
│  localhost:8000                 │
│  Systemd Service                │
└─────────────────────────────────┘
```

---

## 📋 Features

### Analysis Capabilities
✅ URL-based article analysis  
✅ Direct text content analysis  
✅ Multi-factor credibility assessment  
✅ Emotional language detection  
✅ Claim extraction and verification  
✅ Source reputation scoring  
✅ Writing quality analysis  
✅ Similar article detection (cached results)  

### User Experience
✅ Real-time analysis feedback  
✅ Demo article loading  
✅ Beautiful gradient UI  
✅ Responsive design (mobile-friendly)  
✅ Error handling with helpful messages  
✅ Loading states and progress indicators  

---

## 🛠️ Tech Stack

### Frontend
- React 18.2
- Vite 7.1
- Lucide React (Icons)
- CSS3 with Gradients

### Backend
- FastAPI
- Python 3.9+
- Google Generative AI (Gemini)
- BeautifulSoup4 (Web scraping)
- HTTPX (Async HTTP client)

### DevOps & Deployment
- Nginx (Reverse Proxy)
- Docker (Containerization ready)
- Vercel (Frontend hosting)
- Oracle Cloud (Backend hosting)
- Systemd (Service management)
- Let's Encrypt (SSL/TLS)

---

## 📦 Installation

### Prerequisites
- Python 3.9+
- Node.js 16+
- npm or yarn
- Git

### Backend Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/takladuck/fake-news-detector.git
   cd fake-news-detector/backend
   ```

2. **Create virtual environment**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env and add your GEMINI_API_KEY
   ```

5. **Run the server**
   ```bash
   uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```

### Frontend Setup

1. **Navigate to frontend**
   ```bash
   cd ../frontend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Create environment file**
   ```bash
   cp .env.example .env
   # For local development: VITE_API_URL=http://localhost:8000
   # For production: VITE_API_URL=/api
   ```

4. **Run development server**
   ```bash
   npm run dev
   ```

5. **Build for production**
   ```bash
   npm run build
   ```

---

## 🔐 Environment Variables

### Backend (.env)
```properties
GEMINI_API_KEY=your_google_gemini_api_key
```

### Frontend (.env)
```properties
VITE_API_URL=/api
```

---

## 📡 API Endpoints

### Health Check
```
GET /health
```

**Response:**
```json
{
  "status": "healthy",
  "model": "gemini-2.5-flash",
  "cache_size": 4,
  "uptime": "running"
}
```

### Analysis
```
POST /analyze
Content-Type: application/json

{
  "content": "Article text or URL",
  "input_type": "text" | "url"
}
```

**Response:**
```json
{
  "credibilityScore": 75,
  "biasScore": 45,
  "category": "Politics",
  "claims": [...],
  "emotionalTriggers": ["BREAKING", "SHOCKING"],
  "sourceReputation": 80,
  "factCheckResults": 2,
  "writingQuality": 70,
  "recommendations": [...],
  "similarArticles": [],
  "analysisMethod": "Gemini AI Analysis"
}
```

---

## 🚀 Deployment

### Frontend (Vercel)
```bash
# Automatic deployment on push to main branch
# Configured in vercel.json with rewrites
```

### Backend (Oracle Cloud + Systemd)
```bash
# SSH into Oracle server
ssh ubuntu@your-oracle-ip

# Navigate to project
cd /home/ubuntu/fake-news-detector/backend

# Install dependencies in venv
source venv/bin/activate
pip install -r requirements.txt

# Set environment variable
export GEMINI_API_KEY=your_key

# Start systemd service
sudo systemctl start fake-news-detector
sudo systemctl enable fake-news-detector

# Check status
sudo systemctl status fake-news-detector
```

---

## 🔧 Configuration

### Nginx Configuration
```nginx
server {
    listen 80;
    server_name your-oracle-ip;

    location / {
        proxy_pass http://localhost:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        
        # CORS headers
        add_header 'Access-Control-Allow-Origin' '*' always;
        add_header 'Access-Control-Allow-Methods' 'GET, POST, OPTIONS' always;
        add_header 'Access-Control-Allow-Headers' 'Content-Type' always;
    }
}
```

### Systemd Service
```ini
[Unit]
Description=Fake News Detector API
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/fake-news-detector/backend
ExecStart=/home/ubuntu/fake-news-detector/backend/venv/bin/python -m uvicorn main:app --host 0.0.0.0 --port 8000
Restart=always
Environment="GEMINI_API_KEY=your_key"

[Install]
WantedBy=multi-user.target
```

---

## 📊 Performance

- **Response Time**: < 5 seconds average
- **Cache Hit Rate**: 24-hour duration for identical queries
- **Model**: Google Gemini 2.5 Flash (optimized for speed)
- **Scalability**: Horizontal scaling ready with stateless design



## 📝 Project Structure

```
fake-news-detector/
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── main.jsx
│   ├── public/
│   │   └── favicon.svg
│   ├── package.json
│   ├── vite.config.js
│   ├── vercel.json
│   └── .env
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   ├── venv/
│   └── .env
├── .gitignore
└── README.md
```

---

## 👨‍💻 Author

**Mohit Kumar Singh**  
- 🐙 [GitHub](https://github.com/takladuck)
- 💼 [LinkedIn](https://linkedin.com/in/mohittdg)

---

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.


