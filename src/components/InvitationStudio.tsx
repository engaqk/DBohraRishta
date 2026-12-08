'use client';

import React, { useState, useRef } from 'react';
import {
  INVITATION_CATEGORIES,
  INVITATION_TEMPLATES,
  BACKGROUND_PRESETS,
  MOTIF_OPTIONS,
  InvitationCategory,
  InvitationTemplate,
  FrameStyle,
  FontStyle,
} from '@/data/invitationTemplates';
import {
  Sparkles,
  Download,
  Share2,
  Palette,
  Type,
  LayoutTemplate,
  Image as ImageIcon,
  Upload,
  Check,
  RotateCcw,
} from 'lucide-react';

type AspectRatio = '4:5' | '1:1' | '9:16';
type EditorTab = 'templates' | 'background' | 'text' | 'style';

export default function InvitationStudio() {
  const [selectedCategory, setSelectedCategory] = useState<InvitationCategory>('Wedding / Shaadi');
  const [activeTemplateId, setActiveTemplateId] = useState<string>(INVITATION_TEMPLATES[0].id);
  const [activeTab, setActiveTab] = useState<EditorTab>('templates');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('4:5');

  // Editable Card State
  const initial = INVITATION_TEMPLATES[0];
  const [background, setBackground] = useState<string>(initial.background);
  const [customBgImage, setCustomBgImage] = useState<string | null>(null);
  const [bgOverlayOpacity, setBgOverlayOpacity] = useState<number>(0.35);
  const [textColor, setTextColor] = useState<string>(initial.textColor);
  const [accentColor, setAccentColor] = useState<string>(initial.accentColor);
  const [frameStyle, setFrameStyle] = useState<FrameStyle>(initial.frameStyle);
  const [fontStyle, setFontStyle] = useState<FontStyle>(initial.fontStyle);
  const [motif, setMotif] = useState<string>(initial.motif);
  const [showBismillah, setShowBismillah] = useState<boolean>(true);

  const [fields, setFields] = useState({ ...initial.defaults });
  const [isDownloading, setIsDownloading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const categoryTemplates = INVITATION_TEMPLATES.filter((t) => t.category === selectedCategory);

  const applyTemplate = (tpl: InvitationTemplate) => {
    setActiveTemplateId(tpl.id);
    setBackground(tpl.background);
    setCustomBgImage(null);
    setTextColor(tpl.textColor);
    setAccentColor(tpl.accentColor);
    setFrameStyle(tpl.frameStyle);
    setFontStyle(tpl.fontStyle);
    setMotif(tpl.motif);
    setFields({ ...tpl.defaults });
  };

  const handleCategoryChange = (cat: InvitationCategory) => {
    setSelectedCategory(cat);
    const firstInCat = INVITATION_TEMPLATES.find((t) => t.category === cat);
    if (firstInCat) applyTemplate(firstInCat);
  };

  const handleBgImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomBgImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const getFontClass = (f: FontStyle) => {
    switch (f) {
      case 'serif':
        return 'font-serif';
      case 'cursive':
        return 'font-serif italic';
      case 'mono':
        return 'font-mono';
      default:
        return 'font-sans';
    }
  };

  const getAspectClass = (ratio: AspectRatio) => {
    switch (ratio) {
      case '1:1':
        return 'aspect-square max-w-[440px]';
      case '9:16':
        return 'aspect-[9/16] max-w-[360px]';
      default:
        return 'aspect-[4/5] max-w-[420px]';
    }
  };

  const handleDownloadPNG = async () => {
    setIsDownloading(true);
    try {
      const width = 1080;
      const height = aspectRatio === '1:1' ? 1080 : aspectRatio === '9:16' ? 1920 : 1350;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 1. Background
      if (customBgImage) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            const scale = Math.max(width / img.width, height / img.height);
            const x = (width - img.width * scale) / 2;
            const y = (height - img.height * scale) / 2;
            ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
            ctx.fillStyle = `rgba(0,0,0,${bgOverlayOpacity})`;
            ctx.fillRect(0, 0, width, height);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = customBgImage;
        });
      } else if (background.startsWith('linear-gradient')) {
        const colors = background.match(/#[0-9a-fA-F]{6}/g) || ['#4c0519', '#881337'];
        const grad = ctx.createLinearGradient(0, 0, width, height);
        colors.forEach((c, i) => grad.addColorStop(i / Math.max(1, colors.length - 1), c));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      } else {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Frame
      if (frameStyle !== 'none') {
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = frameStyle === 'minimal' ? 4 : 8;
        ctx.strokeRect(48, 48, width - 96, height - 96);
        if (frameStyle === 'gold-double' || frameStyle === 'ornate') {
          ctx.lineWidth = 2;
          ctx.strokeRect(66, 66, width - 132, height - 132);
        }
      }

      // 3. Text
      const fontFamily =
        fontStyle === 'serif' || fontStyle === 'cursive'
          ? 'Georgia, serif'
          : fontStyle === 'mono'
          ? 'monospace'
          : 'system-ui, sans-serif';

      ctx.textAlign = 'center';
      let y = height * 0.14;

      if (showBismillah && fields.bismillah) {
        ctx.fillStyle = accentColor;
        ctx.font = `bold 32px ${fontFamily}`;
        ctx.fillText(fields.bismillah, width / 2, y);
        y += 64;
      }

      if (motif) {
        ctx.font = '64px sans-serif';
        ctx.fillText(motif, width / 2, y);
        y += 72;
      }

      ctx.fillStyle = accentColor;
      ctx.font = `bold 68px ${fontFamily}`;
      ctx.fillText(fields.title, width / 2, y, width - 160);
      y += 60;

      ctx.fillStyle = textColor;
      ctx.font = `28px ${fontFamily}`;
      ctx.fillText(fields.subtitle, width / 2, y, width - 180);
      y += 70;

      ctx.font = `bold 34px ${fontFamily}`;
      ctx.fillText(fields.hostLine, width / 2, y, width - 180);
      y += 90;

      ctx.fillStyle = accentColor;
      ctx.font = `bold 74px ${fontFamily}`;
      ctx.fillText(fields.honoreeLine, width / 2, y, width - 160);
      y += 100;

      ctx.fillStyle = textColor;
      ctx.font = `bold 36px ${fontFamily}`;
      ctx.fillText(fields.date, width / 2, y, width - 180);
      y += 50;

      ctx.font = `30px ${fontFamily}`;
      ctx.fillText(fields.time, width / 2, y, width - 180);
      y += 65;

      ctx.font = `bold 32px ${fontFamily}`;
      ctx.fillText(fields.venue, width / 2, y, width - 180);
      y += 70;

      ctx.fillStyle = accentColor;
      ctx.font = `28px ${fontFamily}`;
      ctx.fillText(fields.rsvp, width / 2, y, width - 180);

      if (fields.duaNote) {
        ctx.fillStyle = textColor;
        ctx.font = `italic 26px ${fontFamily}`;
        ctx.fillText(fields.duaNote, width / 2, height - 105, width - 180);
      }

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${selectedCategory.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_invitation.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setIsDownloading(false);
    }
  };

  const handleShare = async () => {
    const shareText = `${fields.title}\n${fields.honoreeLine}\n📅 ${fields.date} | ⏰ ${fields.time}\n📍 ${fields.venue}\n${fields.rsvp}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: fields.title, text: shareText });
      } catch {
        // User cancelled share
      }
    } else {
      navigator.clipboard?.writeText(shareText);
      alert('Invitation details copied to clipboard!');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-50/60 via-white to-amber-50/50 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-100 text-[#881337] text-xs font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              53DBohraRishta Invitation Studio
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900">
              Create Your Invitation Card
            </h1>
            <p className="text-sm text-gray-600 mt-0.5">
              Choose from 50+ templates across Wedding, Misaaq, Aqeeqa, Varas & Birthday.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => {
                const tpl = INVITATION_TEMPLATES.find((t) => t.id === activeTemplateId) || initial;
                applyTemplate(tpl);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 text-xs font-bold hover:bg-gray-50 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 text-[#881337] text-xs font-bold hover:bg-rose-100 transition"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share
            </button>
            <button
              onClick={handleDownloadPNG}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#881337] text-white text-xs font-bold hover:bg-[#6b0f2b] shadow-md transition disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {isDownloading ? 'Generating...' : 'Download PNG'}
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-2 mb-6">
          {INVITATION_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => handleCategoryChange(cat)}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${
                  active
                    ? 'bg-[#881337] text-white shadow-md scale-[1.02]'
                    : 'bg-white text-gray-700 border border-gray-200 hover:border-rose-300'
                }`}
              >
                {cat} (10)
              </button>
            );
          })}
        </div>

        {/* Main Workspace: Left Controls + Right Live Canvas */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Canva-style Editor */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
            {/* Editor Tabs */}
            <div className="grid grid-cols-4 border-b border-gray-100 bg-gray-50/70">
              {[
                { id: 'templates', label: 'Templates', icon: LayoutTemplate },
                { id: 'background', label: 'Background', icon: ImageIcon },
                { id: 'text', label: 'Edit Text', icon: Type },
                { id: 'style', label: 'Style & Motif', icon: Palette },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as EditorTab)}
                    className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-3.5 px-2 text-xs font-bold border-b-2 transition ${
                      isActive
                        ? 'border-[#881337] text-[#881337] bg-white'
                        : 'border-transparent text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-5 max-h-[620px] overflow-y-auto">
              {/* TAB 1: TEMPLATES GALLERY (10 per category) */}
              {activeTab === 'templates' && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-bold text-gray-800">
                      {selectedCategory} Templates ({categoryTemplates.length})
                    </h2>
                    <span className="text-[11px] text-gray-500">Click any template to apply</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                    {categoryTemplates.map((tpl) => {
                      const isSelected = activeTemplateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          onClick={() => applyTemplate(tpl)}
                          className={`group relative rounded-2xl p-2.5 text-left transition-all border-2 ${
                            isSelected
                              ? 'border-[#881337] ring-2 ring-rose-200 scale-[1.02]'
                              : 'border-gray-100 hover:border-rose-300'
                          }`}
                          style={{ background: tpl.background, color: tpl.textColor }}
                        >
                          <div className="aspect-[4/5] flex flex-col items-center justify-center text-center p-1">
                            <span className="text-xl mb-1">{tpl.motif}</span>
                            <p className="text-[10px] font-bold leading-tight line-clamp-2" style={{ color: tpl.accentColor }}>
                              {tpl.defaults.title}
                            </p>
                            <p className="text-[9px] opacity-80 mt-1 line-clamp-1">{tpl.name}</p>
                          </div>
                          {isSelected && (
                            <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#881337] text-white flex items-center justify-center shadow">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 2: BACKGROUND */}
              {activeTab === 'background' && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2.5">
                      Royal & Cultural Presets
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      {BACKGROUND_PRESETS.map((preset) => (
                        <button
                          key={preset.name}
                          onClick={() => {
                            setCustomBgImage(null);
                            setBackground(preset.value);
                            setTextColor(preset.text);
                            setAccentColor(preset.accent);
                          }}
                          className="rounded-xl p-2 border border-gray-200 hover:border-[#881337] transition text-center"
                          style={{ background: preset.value, color: preset.text }}
                        >
                          <div className="h-8 flex items-center justify-center text-[10px] font-bold">
                            {preset.name}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1.5">
                        Custom Solid Background Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={background.startsWith('#') ? background : '#881337'}
                          onChange={(e) => {
                            setCustomBgImage(null);
                            setBackground(e.target.value);
                          }}
                          className="w-10 h-10 rounded-lg border border-gray-200 cursor-pointer"
                        />
                        <span className="text-xs text-gray-500">Pick any custom color</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1.5">
                        Upload Custom Background Photo
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleBgImageUpload}
                        className="hidden"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Choose Image
                        </button>
                        {customBgImage && (
                          <button
                            onClick={() => setCustomBgImage(null)}
                            className="text-xs text-rose-600 font-semibold hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {customBgImage && (
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        Background Dark Overlay ({Math.round(bgOverlayOpacity * 100)}%)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={0.8}
                        step={0.05}
                        value={bgOverlayOpacity}
                        onChange={(e) => setBgOverlayOpacity(parseFloat(e.target.value))}
                        className="w-full accent-[#881337]"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: EDIT TEXT */}
              {activeTab === 'text' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2 flex items-center justify-between bg-gray-50 px-3 py-2 rounded-xl">
                    <span className="text-xs font-bold text-gray-700">Show Bismillah Header</span>
                    <input
                      type="checkbox"
                      checked={showBismillah}
                      onChange={(e) => setShowBismillah(e.target.checked)}
                      className="w-4 h-4 accent-[#881337]"
                    />
                  </div>
                  {[
                    { key: 'title', label: 'Event Title' },
                    { key: 'honoreeLine', label: 'Honoree / Couple Name(s)' },
                    { key: 'subtitle', label: 'Subtitle / Invitation Line' },
                    { key: 'hostLine', label: 'Host / Family Name' },
                    { key: 'date', label: 'Date' },
                    { key: 'time', label: 'Time' },
                    { key: 'venue', label: 'Venue / Jamaat Khana' },
                    { key: 'rsvp', label: 'RSVP / Contact' },
                    { key: 'duaNote', label: 'Footer Dua / Note' },
                  ].map((item) => (
                    <div key={item.key} className={item.key === 'duaNote' || item.key === 'subtitle' ? 'sm:col-span-2' : ''}>
                      <label className="block text-[11px] font-bold text-gray-600 mb-1">
                        {item.label}
                      </label>
                      <input
                        type="text"
                        value={fields[item.key as keyof typeof fields]}
                        onChange={(e) =>
                          setFields((prev) => ({ ...prev, [item.key]: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-[#881337]"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 4: STYLE & MOTIFS */}
              {activeTab === 'style' && (
                <div className="space-y-5">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-2">Frame Style</label>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'gold-double', label: 'Double Gold' },
                          { id: 'fatemi-arch', label: 'Fatemi Arch' },
                          { id: 'ornate', label: 'Ornate' },
                          { id: 'minimal', label: 'Minimal' },
                          { id: 'none', label: 'No Frame' },
                        ] as { id: FrameStyle; label: string }[]
                      ).map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setFrameStyle(f.id)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                            frameStyle === f.id
                              ? 'bg-[#881337] text-white border-[#881337]'
                              : 'bg-white text-gray-700 border-gray-200 hover:border-rose-300'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-2">Typography</label>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'serif', label: 'Classic Serif' },
                          { id: 'sans', label: 'Modern Sans' },
                          { id: 'cursive', label: 'Elegant Italic' },
                          { id: 'mono', label: 'Clean Mono' },
                        ] as { id: FontStyle; label: string }[]
                      ).map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setFontStyle(f.id)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                            fontStyle === f.id
                              ? 'bg-[#881337] text-white border-[#881337]'
                              : 'bg-white text-gray-700 border-gray-200 hover:border-rose-300'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1.5">Text Color</label>
                      <input
                        type="color"
                        value={textColor}
                        onChange={(e) => setTextColor(e.target.value)}
                        className="w-10 h-10 rounded-lg border border-gray-200 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1.5">Accent / Border Color</label>
                      <input
                        type="color"
                        value={accentColor}
                        onChange={(e) => setAccentColor(e.target.value)}
                        className="w-10 h-10 rounded-lg border border-gray-200 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-2">Decorative Motif</label>
                    <div className="flex flex-wrap gap-2">
                      {MOTIF_OPTIONS.map((m, idx) => (
                        <button
                          key={idx}
                          onClick={() => setMotif(m)}
                          className={`w-10 h-10 rounded-xl border text-lg flex items-center justify-center transition ${
                            motif === m
                              ? 'border-[#881337] bg-rose-50'
                              : 'border-gray-200 hover:border-rose-300'
                          }`}
                        >
                          {m || '🚫'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Live Interactive Card Preview */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="flex items-center gap-2 mb-3 bg-white px-3 py-1.5 rounded-full border border-gray-200 shadow-2xs">
              <span className="text-[11px] font-bold text-gray-500">Size:</span>
              {(['4:5', '1:1', '9:16'] as AspectRatio[]).map((r) => (
                <button
                  key={r}
                  onClick={() => setAspectRatio(r)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition ${
                    aspectRatio === r ? 'bg-[#881337] text-white' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div
              className={`w-full ${getAspectClass(aspectRatio)} rounded-3xl shadow-2xl relative overflow-hidden flex flex-col items-center justify-center p-6 sm:p-8 text-center transition-all duration-300 ${getFontClass(fontStyle)}`}
              style={{
                background: customBgImage ? `url(${customBgImage}) center/cover no-repeat` : background,
                color: textColor,
              }}
            >
              {customBgImage && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ backgroundColor: `rgba(0,0,0,${bgOverlayOpacity})` }}
                />
              )}

              {/* Frame Overlay */}
              {frameStyle !== 'none' && (
                <div
                  className={`absolute inset-4 pointer-events-none ${
                    frameStyle === 'fatemi-arch' ? 'rounded-t-full rounded-b-2xl' : 'rounded-2xl'
                  }`}
                  style={{
                    border: `${frameStyle === 'minimal' ? '1.5px' : '3px'} solid ${accentColor}`,
                  }}
                >
                  {(frameStyle === 'gold-double' || frameStyle === 'ornate') && (
                    <div
                      className="absolute inset-1.5 rounded-xl pointer-events-none"
                      style={{ border: `1px solid ${accentColor}`, opacity: 0.7 }}
                    />
                  )}
                </div>
              )}

              {/* Card Content */}
              <div className="relative z-10 flex flex-col items-center justify-between h-full w-full py-4 px-3">
                <div className="space-y-1.5">
                  {showBismillah && fields.bismillah && (
                    <p className="text-xs sm:text-sm font-bold tracking-wide" style={{ color: accentColor }}>
                      {fields.bismillah}
                    </p>
                  )}
                  {motif && <div className="text-3xl sm:text-4xl py-1">{motif}</div>}
                  <h2
                    className="text-2xl sm:text-3xl font-black tracking-tight leading-tight"
                    style={{ color: accentColor }}
                  >
                    {fields.title}
                  </h2>
                  <p className="text-xs sm:text-sm opacity-90 max-w-xs mx-auto">{fields.subtitle}</p>
                </div>

                <div className="space-y-2 my-2">
                  <p className="text-xs sm:text-sm font-semibold opacity-95">{fields.hostLine}</p>
                  <p
                    className="text-2xl sm:text-3xl font-black tracking-wide py-1"
                    style={{ color: accentColor }}
                  >
                    {fields.honoreeLine}
                  </p>
                </div>

                <div className="space-y-1.5 text-xs sm:text-sm">
                  <p className="font-bold">{fields.date}</p>
                  <p className="opacity-90">{fields.time}</p>
                  <p className="font-semibold pt-1">{fields.venue}</p>
                  <p className="text-xs font-bold pt-1" style={{ color: accentColor }}>
                    {fields.rsvp}
                  </p>
                  {fields.duaNote && (
                    <p className="text-[11px] italic opacity-80 pt-2">{fields.duaNote}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
