# CHANWAY Hotel System

Full-stack hotel management platform with React frontend, Node.js backend, and supporting services.

## Project Structure

```text
chanway-hotel-system/
├── backend/                 # Node.js backend (Express)
│   └── services/
│       ├── customer-service/
│       └── staff-service/
├── frontend/                # React frontend (Vite)
├── ml-features/             # Optional Python ML service
├── package.json
└── README.md
```

## Getting Started

### Prerequisites
- Node.js 18+
- MongoDB
- Python 3.10+ (for `ml-features`)

### Web (frontend)
```bash
cd frontend
npm install
npm run dev
```

### API (backend)
```bash
cd backend
npm install
npm run dev
```

### ML Service (optional)
```bash
cd ml-features
pip install -r requirements.txt
python app.py
```
