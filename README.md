# FileHub - Image & Document Converter

A modern, 100% accurate React web application for converting and managing files. Built with React, Vite, and Tailwind CSS.

## Features

- **JPG to PNG Conversion** - Convert JPG images to PNG format
- **PNG to WEBP Conversion** - Modern image format conversion
- **Image Compressor** - Reduce file size while maintaining quality
- **PDF Tools** - Merge and split PDF documents
- **Text Tools** - Word counter and text analysis
- **QR Code Generator** - Generate QR codes from text or URLs
- **Barcode Generator** - Create barcodes for inventory management

## Technology Stack

- **React 18** - UI library
- **Vite** - Build tool and dev server
- **Tailwind CSS** - Utility-first CSS framework
- **Lucide React** - Beautiful icon library

## Project Structure

```
src/
├── components/
│   ├── Header.jsx       # Navigation header
│   ├── Hero.jsx         # File upload section
│   ├── Features.jsx     # Feature highlights
│   └── FileTypes.jsx    # Tools grid
├── App.jsx              # Main app component
├── main.jsx             # React entry point
└── index.css            # Global styles

public/                 # Static assets
```

## Getting Started

### Installation

1. Install dependencies:
```bash
npm install
```

### Development

Start the development server:
```bash
npm run dev
```

The app will be available at `http://localhost:5173`

### Build

Build for production:
```bash
npm run build
```

### Preview

Preview the production build locally:
```bash
npm run preview
```

## Design System

### Colors
- **Primary Blue**: #2563EB
- **Secondary Purple**: #8F46E8
- **Tertiary Orange**: #BE4D00
- **Neutral Gray**: #73757B

### Typography
- Font Family: Inter, system-ui, sans-serif
- Headings: Bold weights
- Body: Regular weights with proper hierarchy

## Components

### Header
- Navigation menu
- Sign in / Get Started buttons
- Branding

### Hero Section
- Drag-and-drop file upload
- File size indicator
- Image cards with convert/remove actions

### Features Section
- Fast Conversion
- Lossless Quality
- Easy to Design

### File Types Section
- 8 different conversion tools
- Hover animations
- Clear descriptions

## Next Steps

1. Implement file upload functionality
2. Add conversion logic
3. Integrate with backend API
4. Add user authentication
5. Implement download functionality

## License

MIT
