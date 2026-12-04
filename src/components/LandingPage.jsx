import React, { useState } from 'react';
import { ShieldCheck, Sparkles, Users, GraduationCap, UserPlus, HeartHandshake } from 'lucide-react';
import { CHARACTER_AVATARS } from '../../shared/gameConfig.js';
import { apiUrl } from '../utils/apiBase.js';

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

export default function LandingPage({
  onStudentJoined,
  onTeacherLoggedIn,
  onTeacherAccountAuthenticated
}) {
  const [mode, setMode] = useState('student'); // 'student' | 'teacher' | 'signup'
  const [teacherSubMode, setTeacherSubMode] = useState('account'); // 'account' | 'pin'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // 학생 입장 폼
  const [classCode, setClassCode] = useState('APPLE1');
  const [studentNumber, setStudentNumber] = useState('1');
  const [avatar, setAvatar] = useState('apple');

  // 교사 계정 로그인 폼
  const [loginUser, setLoginUser] = useState('demo');
  const [loginPass, setLoginPass] = useState('1234');

  // 교사 학급코드+PIN 간편 입장 폼
  const [teacherCode, setTeacherCode] = useState('APPLE1');
  const [teacherPin, setTeacherPin] = useState('1234');

  // 교사 회원가입 폼
  const [regUser, setRegUser] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regName, setRegName] = useState('');
  const [regSchool, setRegSchool] = useState('');

  const handleStudentSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/student/join'), {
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

  const handleTeacherAccountLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/teacher/account-login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUser.trim(), password: loginPass })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '교사 로그인에 실패했습니다.');
      onTeacherAccountAuthenticated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTeacherPinSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const code = teacherCode.trim().toUpperCase();
      const res = await fetch(apiUrl('/api/teacher/login'), {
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

  const handleTeacherSignup = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/teacher/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: regUser.trim(),
          password: regPass,
          displayName: regName.trim(),
          schoolName: regSchool.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '교사 회원등록에 실패했습니다.');
      onTeacherAccountAuthenticated(data);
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
              <GraduationCap size={16} /> 교사 로그인
            </button>
            <button
              className={`mode-tab ${mode === 'signup' ? 'active' : ''}`}
              onClick={() => {
                setMode('signup');
                setError('');
              }}
            >
              <UserPlus size={16} /> 교사 회원등록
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
            <div className="entry-form">
              <div className="sub-tabs" style={{ marginBottom: 4 }}>
                <button
                  type="button"
                  className={`sub-tab ${teacherSubMode === 'account' ? 'active' : ''}`}
                  onClick={() => {
                    setTeacherSubMode('account');
                    setError('');
                  }}
                >
                  👤 교사 계정 (내 학습 리스트)
                </button>
                <button
                  type="button"
                  className={`sub-tab ${teacherSubMode === 'pin' ? 'active' : ''}`}
                  onClick={() => {
                    setTeacherSubMode('pin');
                    setError('');
                  }}
                >
                  🔑 학급 코드 + PIN
                </button>
              </div>

              {teacherSubMode === 'account' ? (
                <form onSubmit={handleTeacherAccountLogin} className="entry-form">
                  <div className="demo-banner teacher">
                    <span>👩‍🏫 체험 교사 계정: 아이디 <strong>demo</strong> / 비밀번호 <strong>1234</strong></span>
                    <button
                      type="button"
                      className="mini-pill-btn"
                      onClick={() => {
                        setLoginUser('demo');
                        setLoginPass('1234');
                      }}
                    >
                      자동 입력
                    </button>
                  </div>

                  <label className="field">
                    <span>교사 아이디</span>
                    <input
                      type="text"
                      value={loginUser}
                      onChange={(e) => setLoginUser(e.target.value)}
                      placeholder="가입한 아이디 입력"
                      required
                    />
                  </label>
                  <label className="field">
                    <span>비밀번호</span>
                    <input
                      type="password"
                      value={loginPass}
                      onChange={(e) => setLoginPass(e.target.value)}
                      placeholder="비밀번호 입력"
                      required
                    />
                  </label>
                  <button type="submit" className="primary-btn teacher large" disabled={loading}>
                    {loading ? '불러오는 중...' : '📚 내 학습(학급) 리스트 열기'}
                  </button>
                  <p className="privacy-footnote">
                    로그인하면 내가 생성한 모든 학급 리스트를 한눈에 관리할 수 있어요.
                  </p>
                </form>
              ) : (
                <form onSubmit={handleTeacherPinSubmit} className="entry-form">
                  <div className="demo-banner teacher">
                    <span>🔑 체험용 코드 <strong>APPLE1</strong> / PIN <strong>1234</strong></span>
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
                    {loading ? '대시보드 불러오는 중...' : '📊 학급 대시보드 바로 열기'}
                  </button>
                </form>
              )}
            </div>
          )}

          {mode === 'signup' && (
            <form onSubmit={handleTeacherSignup} className="entry-form">
              <div className="demo-banner teacher">
                <span>✨ 교사 회원등록 후 내가 만든 모든 학급/학습방을 목록으로 관리하세요!</span>
              </div>
              <div className="form-row-2">
                <label className="field">
                  <span>교사 아이디 (3~20자)</span>
                  <input
                    type="text"
                    value={regUser}
                    onChange={(e) => setRegUser(e.target.value)}
                    placeholder="예: teacher_park"
                    minLength={3}
                    maxLength={20}
                    required
                  />
                </label>
                <label className="field">
                  <span>비밀번호 (4자 이상)</span>
                  <input
                    type="password"
                    value={regPass}
                    onChange={(e) => setRegPass(e.target.value)}
                    placeholder="비밀번호 입력"
                    minLength={4}
                    required
                  />
                </label>
              </div>
              <div className="form-row-2">
                <label className="field">
                  <span>선생님 성함 / 호칭</span>
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="예: 박선생님"
                    maxLength={30}
                    required
                  />
                </label>
                <label className="field">
                  <span>학교명 (선택)</span>
                  <input
                    type="text"
                    value={regSchool}
                    onChange={(e) => setRegSchool(e.target.value)}
                    placeholder="예: 사과나무초"
                    maxLength={40}
                  />
                </label>
              </div>
              <button type="submit" className="primary-btn teacher large" disabled={loading}>
                {loading ? '등록 중...' : '👩‍🏫 교사 회원등록 완료 & 내 학습 리스트로 이동'}
              </button>
              <p className="privacy-footnote">
                학생은 회원가입 없이 학급 코드와 번호만으로 입장합니다.
              </p>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
