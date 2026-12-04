import React, { useState } from 'react';
import { ShieldCheck, Sparkles, Users, GraduationCap, PlusCircle, HeartHandshake } from 'lucide-react';
import { CHARACTER_AVATARS } from '../../shared/gameConfig.js';

function SymbolicTreeIllustration() {
  return (
    <svg viewBox="0 0 260 220" className="hero-tree-svg" aria-label="AppleTree 상징 일러스트">
      <defs>
        <radialGradient id="treeGlow" cx="50%" cy="40%" r="50%">
          <stop offset="0%" stopColor="#fff3bf" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#fff3bf" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="130" cy="95" r="92" fill="url(#treeGlow)" />
      {/* 잔디 언덕 */}
      <ellipse cx="130" cy="196" rx="95" ry="18" fill="#8ce99a" />
      <ellipse cx="130" cy="194" rx="68" ry="11" fill="#69db7c" />
      {/* 나무 기둥 */}
      <path d="M112 192 Q117 150 114 115 L146 115 Q143 150 150 192 Z" fill="#8d5524" stroke="#5c3415" strokeWidth="3" />
      <text x="131" y="164" textAnchor="middle" fontSize="14" fill="#ffa8a8">♥</text>
      {/* 나뭇잎 */}
      <circle cx="88" cy="100" r="38" fill="#40c057" stroke="#2b8a3e" strokeWidth="3" />
      <circle cx="172" cy="100" r="38" fill="#37b24d" stroke="#2b8a3e" strokeWidth="3" />
      <circle cx="105" cy="64" r="38" fill="#51cf66" stroke="#2b8a3e" strokeWidth="3" />
      <circle cx="155" cy="64" r="38" fill="#40c057" stroke="#2b8a3e" strokeWidth="3" />
      <circle cx="130" cy="52" r="42" fill="#69db7c" stroke="#2b8a3e" strokeWidth="3" />
      <circle cx="130" cy="90" r="44" fill="#51cf66" />
      {/* 사과 & 황금 열매들 */}
      <g className="floating-apple">
        <circle cx="94" cy="96" r="10" fill="#ff5252" stroke="#a61e4d" strokeWidth="2" />
        <circle cx="91" cy="93" r="2.5" fill="#fff" opacity="0.7" />
        <circle cx="164" cy="92" r="10" fill="#ffd43b" stroke="#e67700" strokeWidth="2" />
        <circle cx="161" cy="89" r="2.5" fill="#fff" opacity="0.7" />
        <circle cx="128" cy="62" r="11" fill="#ff5252" stroke="#a61e4d" strokeWidth="2" />
        <circle cx="124" cy="58" r="2.8" fill="#fff" opacity="0.7" />
        <circle cx="108" cy="68" r="8.5" fill="#ffd43b" stroke="#e67700" strokeWidth="2" />
        <circle cx="152" cy="66" r="8.5" fill="#ff5252" stroke="#a61e4d" strokeWidth="2" />
        <circle cx="132" cy="102" r="9" fill="#ffd43b" stroke="#e67700" strokeWidth="2" />
      </g>
      {/* 반짝임 */}
      <text x="58" y="64" fontSize="16">✨</text>
      <text x="196" y="68" fontSize="15">🌸</text>
      <text x="182" y="138" fontSize="14">💛</text>
      <text x="64" y="142" fontSize="14">🍎</text>
    </svg>
  );
}

export default function LandingPage({ onStudentJoined, onTeacherLoggedIn }) {
  const [mode, setMode] = useState('student'); // 'student' | 'teacher' | 'create'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // 학생 입장 폼
  const [classCode, setClassCode] = useState('APPLE1');
  const [studentNumber, setStudentNumber] = useState('1');
  const [avatar, setAvatar] = useState('apple');

  // 교사 로그인 폼
  const [teacherCode, setTeacherCode] = useState('APPLE1');
  const [teacherPin, setTeacherPin] = useState('1234');

  // 학급 생성 폼
  const [newClassName, setNewClassName] = useState('');
  const [newStudentCount, setNewStudentCount] = useState('25');
  const [newPin, setNewPin] = useState('');
  const [createdResult, setCreatedResult] = useState(null);

  const handleStudentSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/student/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: classCode.trim().toUpperCase(),
          studentNumber: Number(studentNumber),
          avatar
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '입장에 실패했어요.');
      onStudentJoined({
        code: data.code,
        studentNumber: Number(studentNumber),
        avatar,
        initialView: data
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTeacherSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const code = teacherCode.trim().toUpperCase();
      const res = await fetch('/api/teacher/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, teacherPin: teacherPin.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '교사 로그인에 실패했습니다.');
      onTeacherLoggedIn({ code, teacherPin: teacherPin.trim(), initialData: data });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClass = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/classrooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newClassName.trim(),
          studentCount: Number(newStudentCount),
          teacherPin: newPin.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '학급 생성에 실패했습니다.');
      setCreatedResult({ ...data, teacherPin: newPin.trim() });
      setTeacherCode(data.code);
      setTeacherPin(newPin.trim());
      setClassCode(data.code);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="landing-page">
      <div className="landing-grid">
        {/* 왼쪽: 브랜드 & 가치 소개 */}
        <section className="landing-hero">
          <div className="brand-pill">
            <Sparkles size={16} /> 학기말 학급 감정 소통 메타버스
          </div>
          <h1 className="hero-title">
            우리 반 <span className="accent-red">AppleTree</span>
            <br />
            사과와 감사의 숲
          </h1>
          <p className="hero-subtitle">
            이름이나 이메일 같은 <strong>개인정보 없이</strong>, <strong>학급 코드와 학생 번호</strong>만으로
            안전하게 서운했던 마음은 사과로 풀고, 고마웠던 마음은 행복 열매로 키워요!
          </p>

          <SymbolicTreeIllustration />

          <div className="feature-chips">
            <div className="feature-chip">
              <ShieldCheck size={18} className="icon-green" />
              <div>
                <strong>개인정보 Zero · 비속어 실시간 차단</strong>
                <span>학급 코드 + 번호로 익명·안전 소통, 고운 말 경고 시스템</span>
              </div>
            </div>
            <div className="feature-chip">
              <HeartHandshake size={18} className="icon-red" />
              <div>
                <strong>사과 포인트 🍎 & 행복 포인트 💛</strong>
                <span>마음을 나누고 화해할수록 우리 반 사과나무가 5단계로 성장해요</span>
              </div>
            </div>
            <div className="feature-chip">
              <Users size={18} className="icon-amber" />
              <div>
                <strong>젭(ZEP)처럼 귀여운 캐릭터 2D 광장</strong>
                <span>직접 돌아다니며 친구에게 말풍선과 따뜻한 마음을 전해요</span>
              </div>
            </div>
          </div>
        </section>

        {/* 오른쪽: 입장 & 생성 카드 */}
        <section className="landing-card">
          <div className="mode-tabs">
            <button
              className={`mode-tab ${mode === 'student' ? 'active' : ''}`}
              onClick={() => {
                setMode('student');
                setError('');
              }}
            >
              🎒 학생 입장
            </button>
            <button
              className={`mode-tab ${mode === 'teacher' ? 'active' : ''}`}
              onClick={() => {
                setMode('teacher');
                setError('');
              }}
            >
              <GraduationCap size={16} /> 교사 대시보드
            </button>
            <button
              className={`mode-tab ${mode === 'create' ? 'active' : ''}`}
              onClick={() => {
                setMode('create');
                setError('');
                setCreatedResult(null);
              }}
            >
              <PlusCircle size={16} /> 새 학급
            </button>
          </div>

          {error && <div className="alert-box error">{error}</div>}

          {mode === 'student' && (
            <form onSubmit={handleStudentSubmit} className="entry-form">
              <div className="demo-banner">
                <span>🌟 바로 체험해 보기: 체험 학급 코드 <strong>APPLE1</strong> (1~25번)</span>
                <button
                  type="button"
                  className="mini-pill-btn"
                  onClick={() => {
                    setClassCode('APPLE1');
                    setStudentNumber(String(Math.floor(Math.random() * 5) + 1));
                  }}
                >
                  체험 입력
                </button>
              </div>

              <div className="form-row-2">
                <label className="field">
                  <span>학급 코드</span>
                  <input
                    type="text"
                    value={classCode}
                    onChange={(e) => setClassCode(e.target.value.toUpperCase())}
                    placeholder="예: APPLE1"
                    maxLength={10}
                    required
                  />
                </label>
                <label className="field">
                  <span>내 학생 번호 (이름 입력 X)</span>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={studentNumber}
                    onChange={(e) => setStudentNumber(e.target.value)}
                    placeholder="예: 7"
                    required
                  />
                </label>
              </div>

              <div className="field">
                <span>맵에서 움직일 귀여운 캐릭터 선택</span>
                <div className="avatar-picker-grid">
                  {CHARACTER_AVATARS.map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      className={`avatar-option ${avatar === c.id ? 'selected' : ''}`}
                      onClick={() => setAvatar(c.id)}
                    >
                      <span className="avatar-emoji">{c.emoji}</span>
                      <span className="avatar-name">{c.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button type="submit" className="primary-btn large" disabled={loading}>
                {loading ? '사과나무 광장으로 이동 중...' : '🌳 사과나무 광장 입장하기'}
              </button>
              <p className="privacy-footnote">
                🔒 학생의 실명·이메일 등 개인정보는 수집하지 않습니다.
              </p>
            </form>
          )}

          {mode === 'teacher' && (
            <form onSubmit={handleTeacherSubmit} className="entry-form">
              <div className="demo-banner teacher">
                <span>👩‍🏫 체험용 교사 계정: 코드 <strong>APPLE1</strong> / PIN <strong>1234</strong></span>
                <button
                  type="button"
                  className="mini-pill-btn"
                  onClick={() => {
                    setTeacherCode('APPLE1');
                    setTeacherPin('1234');
                  }}
                >
                  자동 입력
                </button>
              </div>

              <label className="field">
                <span>학급 코드</span>
                <input
                  type="text"
                  value={teacherCode}
                  onChange={(e) => setTeacherCode(e.target.value.toUpperCase())}
                  placeholder="예: APPLE1"
                  required
                />
              </label>

              <label className="field">
                <span>교사 비밀번호 (PIN)</span>
                <input
                  type="password"
                  value={teacherPin}
                  onChange={(e) => setTeacherPin(e.target.value)}
                  placeholder="4자리 이상 비밀번호"
                  required
                />
              </label>

              <button type="submit" className="primary-btn teacher large" disabled={loading}>
                {loading ? '대시보드 불러오는 중...' : '📊 교사 대시보드 열기'}
              </button>
              <p className="privacy-footnote">
                교사 대시보드에서 실시간 소통 내용, 비속어 경고 알림, 학생 참여도를 확인할 수 있습니다.
              </p>
            </form>
          )}

          {mode === 'create' && (
            <div className="entry-form">
              {createdResult ? (
                <div className="created-success-card">
                  <div className="created-icon">🎉</div>
                  <h3>새 학급 사과나무가 심어졌어요!</h3>
                  <p>학생들에게 아래 <strong>학급 코드</strong>만 알려주면 바로 입장할 수 있습니다.</p>
                  <div className="big-code-box">
                    <span>학급 코드</span>
                    <strong>{createdResult.code}</strong>
                  </div>
                  <div className="created-meta">
                    <span>학급명: {createdResult.name}</span>
                    <span>학생 수: 1번 ~ {createdResult.studentCount}번</span>
                  </div>
                  <div className="created-actions">
                    <button
                      className="primary-btn teacher"
                      onClick={() => {
                        setMode('teacher');
                        setTeacherCode(createdResult.code);
                        setTeacherPin(createdResult.teacherPin);
                      }}
                    >
                      교사 대시보드로 이동
                    </button>
                    <button
                      className="secondary-btn"
                      onClick={() => {
                        setMode('student');
                        setClassCode(createdResult.code);
                      }}
                    >
                      학생 화면 체험
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCreateClass} className="entry-form">
                  <label className="field">
                    <span>학급 이름</span>
                    <input
                      type="text"
                      value={newClassName}
                      onChange={(e) => setNewClassName(e.target.value)}
                      placeholder="예: 6학년 3반 따뜻한 사과나무"
                      maxLength={40}
                      required
                    />
                  </label>
                  <div className="form-row-2">
                    <label className="field">
                      <span>학급 학생 수 (1~200번)</span>
                      <input
                        type="number"
                        min={5}
                        max={200}
                        value={newStudentCount}
                        onChange={(e) => setNewStudentCount(e.target.value)}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>교사 PIN (4자리 이상)</span>
                      <input
                        type="password"
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value)}
                        placeholder="예: 2026"
                        minLength={4}
                        maxLength={12}
                        required
                      />
                    </label>
                  </div>
                  <button type="submit" className="primary-btn large" disabled={loading}>
                    {loading ? '학급 만드는 중...' : '🌱 우리 반 AppleTree 만들기'}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
