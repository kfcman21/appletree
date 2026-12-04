import React, { useState } from 'react';
import {
  PlusCircle,
  LogOut,
  Copy,
  Check,
  Trash2,
  BarChart3,
  Users,
  MessageSquareHeart,
  ShieldAlert,
  Trees,
  RefreshCw,
  X
} from 'lucide-react';
import { getTreeStage, MAP_THEMES, MAX_TREE_LEVEL } from '../../shared/gameConfig.js';
import { apiUrl } from '../utils/apiBase.js';

export default function TeacherPortal({ account, initialClasses, onOpenDashboard, onLogout }) {
  const { token, teacher } = account;
  const [classes, setClasses] = useState(initialClasses || []);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');
  const [error, setError] = useState('');

  // 새 학급(학습) 생성 폼
  const [newName, setNewName] = useState('');
  const [newCount, setNewCount] = useState('25');
  const [newPin, setNewPin] = useState('1234');
  const [newTheme, setNewTheme] = useState('spring');
  const [creating, setCreating] = useState(false);

  const refreshList = async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/teacher/my-classes'), {
        headers: { 'x-teacher-token': token }
      });
      if (res.ok) {
        const data = await res.json();
        setClasses(data.classes || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOpenClass = async (cls) => {
    setError('');
    try {
      const res = await fetch(apiUrl(`/api/teacher/${cls.code}/dashboard`), {
        headers: {
          'x-teacher-token': token,
          'x-teacher-pin': cls.teacherPin || ''
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '대시보드를 열 수 없습니다.');
      onOpenDashboard({
        code: cls.code,
        teacherPin: cls.teacherPin || '',
        teacherToken: token,
        initialData: data
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const openCreateModal = () => {
    setError('');
    setNewName('');
    setNewCount('25');
    setNewPin('1234');
    setNewTheme('spring');
    setShowCreate(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await fetch(apiUrl('/api/classrooms'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-teacher-token': token
        },
        body: JSON.stringify({
          name: newName.trim(),
          studentCount: Number(newCount),
          teacherPin: newPin.trim(),
          theme: newTheme
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '학급 생성에 실패했습니다.');
      setShowCreate(false);
      setNewName('');
      setNewCount('25');
      setNewPin('1234');
      setNewTheme('spring');
      if (Array.isArray(data.classes)) {
        setClasses(data.classes);
      } else {
        await refreshList();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (code, name) => {
    if (!window.confirm(`"${name}" (${code}) 학급을 삭제하시겠습니까?`)) return;
    setError('');
    try {
      const res = await fetch(apiUrl(`/api/teacher/${code}`), {
        method: 'DELETE',
        headers: { 'x-teacher-token': token }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '삭제할 수 없습니다.');
      setClasses(data.classes || []);
    } catch (err) {
      setError(err.message);
    }
  };

  const copyCode = (code) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 1800);
  };

  return (
    <div className="teacher-dashboard">
      <header className="teacher-header">
        <div className="teacher-brand">
          <span className="teacher-logo">🍎 AppleTree 교사 마이페이지</span>
          <span className="teacher-class-pill">
            <strong>{teacher.displayName}</strong>
            {teacher.schoolName ? ` · ${teacher.schoolName}` : ''} (@{teacher.username})
          </span>
        </div>

        <div className="teacher-header-actions">
          <button className="secondary-btn small" onClick={refreshList} disabled={loading}>
            <RefreshCw size={15} /> 새로고침
          </button>
          <button className="primary-btn small" onClick={openCreateModal}>
            <PlusCircle size={16} /> 새 학급(학습) 만들기
          </button>
          <button className="secondary-btn small" onClick={onLogout}>
            <LogOut size={15} /> 로그아웃
          </button>
        </div>
      </header>

      <main className="teacher-content" style={{ marginTop: 24 }}>
        {error && <div className="alert-box error">{error}</div>}

        <div className="portal-intro-row">
          <div>
            <h2>📚 내가 생성한 학습(학급) 리스트 ({classes.length}개)</h2>
            <p className="muted-text">
              생성한 학급 카드를 클릭하면 PIN 입력 없이 바로 실시간 교사 대시보드로 이동합니다.
            </p>
          </div>
        </div>

        {classes.length === 0 ? (
          <div className="panel-card portal-empty">
            <div style={{ fontSize: 44, marginBottom: 10 }}>🌱</div>
            <h3>아직 생성한 학급(학습방)이 없습니다!</h3>
            <p className="muted-text" style={{ marginBottom: 16 }}>
              우리 반 AppleTree를 새로 만들어 학생들에게 학급 코드를 공유해 보세요.
            </p>
            <button className="primary-btn" onClick={openCreateModal}>
              <PlusCircle size={17} /> 첫 번째 학급 만들기
            </button>
          </div>
        ) : (
          <div className="portal-class-grid">
            {classes.map((cls) => {
              const stage = getTreeStage(cls.totalPoints || 0);
              const theme = MAP_THEMES[cls.theme] || MAP_THEMES.spring;
              return (
                <div key={cls.code} className="portal-class-card">
                  <div className="pcc-top">
                    <span className="pcc-code-badge">{cls.code}</span>
                    <span className="pcc-theme-tag">{theme.shortName}</span>
                    {cls.frozen && <span className="muted-tag">일시중지</span>}
                    <button
                      type="button"
                      className="icon-tiny-btn"
                      onClick={() => copyCode(cls.code)}
                      title="학급 코드 복사"
                    >
                      {copiedCode === cls.code ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>

                  <h3 className="pcc-title">{cls.name}</h3>
                  <div className="pcc-tree-line">
                    <span>
                      {stage.current.badge} Lv.{stage.current.level}/{MAX_TREE_LEVEL} {stage.current.name}
                    </span>
                  </div>

                  <div className="pcc-stats-row">
                    <span>
                      <Users size={14} /> 접속 {cls.onlineCount}/{cls.studentCount}명
                    </span>
                    <span>
                      <MessageSquareHeart size={14} /> 편지 {cls.messageCount}건
                    </span>
                    <span className={cls.warningCount > 0 ? 'warn-num-red' : ''}>
                      <ShieldAlert size={14} /> 경고 {cls.warningCount}
                    </span>
                  </div>

                  <div className="pcc-points">
                    <span>🍎 사과 {cls.classPoints?.applePoints || 0}</span>
                    <span>💛 행복 {cls.classPoints?.happinessPoints || 0}</span>
                    <span className="pcc-pin">PIN: {cls.teacherPin}</span>
                  </div>

                  <div className="pcc-actions">
                    <button className="primary-btn teacher small" onClick={() => handleOpenClass(cls)}>
                      <BarChart3 size={15} /> 대시보드 열기
                    </button>
                    {cls.code !== 'APPLE1' && (
                      <button
                        className="ghost-small-btn mute"
                        onClick={() => handleDelete(cls.code, cls.name)}
                        title="학급 삭제"
                      >
                        <Trash2 size={14} /> 삭제
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* 새 학급(학습) 생성 모달 */}
      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>🌱 새 학급(학습) 사과나무 만들기</h3>
              <button className="close-x" onClick={() => setShowCreate(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="entry-form">
              <label className="field">
                <span>학급 / 활동 이름</span>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="예: 2026 5학년 3반 학기말 사과나무"
                  maxLength={40}
                  required
                />
              </label>
              <div className="form-row-2">
                <label className="field">
                  <span>학생 수 (5~200명)</span>
                  <input
                    type="number"
                    min={5}
                    max={200}
                    value={newCount}
                    onChange={(e) => setNewCount(e.target.value)}
                    required
                  />
                </label>
                <label className="field">
                  <span>학급 보조 PIN (4자리 이상)</span>
                  <input
                    type="text"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    minLength={4}
                    maxLength={12}
                    required
                  />
                </label>
              </div>
              <label className="field">
                <span>초기 광장 배경 테마</span>
                <select value={newTheme} onChange={(e) => setNewTheme(e.target.value)}>
                  {Object.values(MAP_THEMES).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="modal-actions">
                <button type="button" className="secondary-btn" onClick={() => setShowCreate(false)}>
                  취소
                </button>
                <button type="submit" className="primary-btn" disabled={creating}>
                  {creating ? '생성 중...' : '🌳 학급 생성하고 리스트에 추가'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
