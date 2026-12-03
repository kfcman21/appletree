import React, { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import {
  ShieldAlert,
  Users,
  MessageSquareHeart,
  Trees,
  LogOut,
  PauseCircle,
  PlayCircle,
  VolumeX,
  Volume2,
  EyeOff,
  Eye,
  Plus,
  X,
  RotateCcw,
  KeyRound,
  BellRing,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { EMOTION_TEMPLATES, getTreeStage } from '../../shared/gameConfig.js';

function formatTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

export default function TeacherDashboard({ session, onExit }) {
  const { code, teacherPin } = session;
  const [data, setData] = useState(session.initialData);
  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'safety' | 'roster' | 'share'
  const [msgFilter, setMsgFilter] = useState('all'); // 'all' | 'thanks' | 'apology' | 'upset'
  const [newWord, setNewWord] = useState('');
  const [liveAlert, setLiveAlert] = useState(null);

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-teacher-pin': teacherPin
  };

  useEffect(() => {
    let socketConnected = false;
    let lastWarnId = session.initialData?.warnings?.[0]?.id || null;

    const socket = io({
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 2,
      timeout: 3000
    });

    socket.on('connect', () => {
      socketConnected = true;
      socket.emit('teacher:join', { code, teacherPin });
    });

    socket.on('disconnect', () => {
      socketConnected = false;
    });

    socket.on('connect_error', () => {
      socketConnected = false;
    });

    socket.on('teacher:update', (updated) => {
      setData(updated);
      if (updated?.warnings?.[0]?.id) {
        lastWarnId = updated.warnings[0].id;
      }
    });

    socket.on('teacher:warning-alert', (warning) => {
      lastWarnId = warning?.id || lastWarnId;
      setLiveAlert(warning);
    });

    // Serverless(Vercel) 자동 폴링 폴백
    const poll = setInterval(async () => {
      if (socketConnected) return;
      try {
        const res = await fetch(`/api/teacher/${code}/dashboard`, {
          headers: { 'x-teacher-pin': teacherPin }
        });
        if (!res.ok) return;
        const updated = await res.json();
        setData(updated);
        const newestWarn = updated?.warnings?.[0];
        if (newestWarn && newestWarn.id !== lastWarnId) {
          lastWarnId = newestWarn.id;
          setLiveAlert(newestWarn);
        }
      } catch {
        // ignore transient error
      }
    }, 2500);

    return () => {
      clearInterval(poll);
      socket.disconnect();
    };
  }, [code, teacherPin]);

  const postAction = async (endpoint, body) => {
    const res = await fetch(`/api/teacher/${code}/${endpoint}`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(body)
    });
    if (res.ok) {
      const updated = await res.json();
      setData(updated);
    }
  };

  const handleToggleFreeze = () => {
    postAction('freeze', { frozen: !data.frozen });
  };

  const handleToggleMute = (studentNumber, currentlyMuted) => {
    postAction('mute', { studentNumber, muted: !currentlyMuted });
  };

  const handleResetWarnings = (studentNumber) => {
    postAction('reset-warnings', { studentNumber });
  };

  const handleToggleHide = (messageId, currentlyHidden) => {
    postAction(`messages/${messageId}/hide`, { hidden: !currentlyHidden });
  };

  const handleAddBadWord = (e) => {
    e.preventDefault();
    const w = newWord.trim();
    if (!w) return;
    const nextWords = Array.from(new Set([...(data.customBadWords || []), w]));
    postAction('bad-words', { words: nextWords });
    setNewWord('');
  };

  const handleRemoveBadWord = (word) => {
    const nextWords = (data.customBadWords || []).filter((w) => w !== word);
    postAction('bad-words', { words: nextWords });
  };

  const classPoints = data?.classPoints || { applePoints: 0, happinessPoints: 0 };
  const totalPts = classPoints.applePoints + classPoints.happinessPoints;
  const treeStage = getTreeStage(totalPts);

  const stats = useMemo(() => {
    const messages = data?.messages || [];
    const thanksCount = messages.filter((m) => m.type === 'thanks').length;
    const appleMsgs = messages.filter((m) => m.type !== 'thanks');
    const reconciledCount = appleMsgs.filter((m) => m.status === 'reconciled').length;
    const lonelyStudents = (data?.studentRoster || []).filter((s) => s.receivedCount === 0);
    return {
      totalMessages: messages.length,
      thanksCount,
      appleMsgCount: appleMsgs.length,
      reconciledCount,
      warningCount: (data?.warnings || []).length,
      lonelyCount: lonelyStudents.length
    };
  }, [data]);

  const filteredMessages = useMemo(() => {
    const list = data?.messages || [];
    if (msgFilter === 'all') return list;
    return list.filter((m) => m.type === msgFilter);
  }, [data?.messages, msgFilter]);

  return (
    <div className="teacher-dashboard">
      {/* 상단 바 */}
      <header className="teacher-header">
        <div className="teacher-brand">
          <span className="teacher-logo">🍎 AppleTree 교사 대시보드</span>
          <span className="teacher-class-pill">
            <strong>{data?.name}</strong> · 코드 <code>{code}</code>
          </span>
        </div>

        <div className="teacher-header-actions">
          <button
            className={`freeze-btn ${data?.frozen ? 'frozen' : ''}`}
            onClick={handleToggleFreeze}
          >
            {data?.frozen ? (
              <>
                <PlayCircle size={17} /> 활동 재개하기
              </>
            ) : (
              <>
                <PauseCircle size={17} /> 활동 일시 중지
              </>
            )}
          </button>
          <button className="secondary-btn small" onClick={onExit}>
            <LogOut size={16} /> 나가기
          </button>
        </div>
      </header>

      {/* 실시간 비속어 경고 팝업 배너 */}
      {liveAlert && (
        <div className="live-warning-banner">
          <div className="live-warning-left">
            <BellRing size={20} />
            <div>
              <strong>🚨 실시간 비속어 차단 알림: {liveAlert.studentNumber}번 학생</strong>
              <span>
                ({liveAlert.context === 'chat' ? '광장 채팅' : liveAlert.context === 'reply' ? '답장' : '감정 편지'})
                감지 표현: [{liveAlert.matchedWords?.join(', ')}] · 누적 경고 {liveAlert.warningCountAfter}회
                {liveAlert.autoMuted ? ' (자동 제한됨)' : ''}
              </span>
            </div>
          </div>
          <div className="live-warning-right">
            <button
              className="mini-white-btn"
              onClick={() => {
                setActiveTab('safety');
                setLiveAlert(null);
              }}
            >
              상세 확인
            </button>
            <button className="close-x light" onClick={() => setLiveAlert(null)}>
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* 핵심 요약 KPI 카드 */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon green">
            <Users size={22} />
          </div>
          <div>
            <span className="kpi-label">실시간 접속 학생</span>
            <strong className="kpi-value">
              {data?.onlineNumbers?.length || 0} <small>/ {data?.studentCount}명</small>
            </strong>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon amber">
            <MessageSquareHeart size={22} />
          </div>
          <div>
            <span className="kpi-label">나눈 마음 (고마움 / 사과·화해)</span>
            <strong className="kpi-value">
              {stats.totalMessages}건{' '}
              <small>
                (💛{stats.thanksCount} · 🤝{stats.reconciledCount}/{stats.appleMsgCount})
              </small>
            </strong>
          </div>
        </div>

        <div className={`kpi-card ${stats.warningCount > 0 ? 'has-warning' : ''}`}>
          <div className="kpi-icon red">
            <ShieldAlert size={22} />
          </div>
          <div>
            <span className="kpi-label">비속어 차단 & 경고</span>
            <strong className="kpi-value">
              {stats.warningCount}건 <small>자동 필터 작동 중</small>
            </strong>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon tree">
            <Trees size={22} />
          </div>
          <div>
            <span className="kpi-label">우리 반 AppleTree</span>
            <strong className="kpi-value">
              Lv.{treeStage.current.level} <small>🍎{classPoints.applePoints} · 💛{classPoints.happinessPoints}</small>
            </strong>
          </div>
        </div>
      </section>

      {/* 네비게이션 탭 */}
      <nav className="teacher-tabs">
        <button className={activeTab === 'feed' ? 'active' : ''} onClick={() => setActiveTab('feed')}>
          💬 실시간 소통 모니터링 ({stats.totalMessages})
        </button>
        <button className={activeTab === 'safety' ? 'active' : ''} onClick={() => setActiveTab('safety')}>
          🚨 비속어 경고 & 금지어 관리 ({stats.warningCount})
        </button>
        <button className={activeTab === 'roster' ? 'active' : ''} onClick={() => setActiveTab('roster')}>
          👥 학생 번호별 참여 현황 (관심 필요 {stats.lonelyCount})
        </button>
        <button className={activeTab === 'share' ? 'active' : ''} onClick={() => setActiveTab('share')}>
          <KeyRound size={15} /> 학급 코드 화면 공유
        </button>
      </nav>

      {/* 탭 본문 */}
      <main className="teacher-content">
        {/* 1. 실시간 소통 모니터링 */}
        {activeTab === 'feed' && (
          <div className="teacher-two-col">
            <section className="panel-card">
              <div className="panel-head">
                <h3>💌 학생 간 감정 편지 전체 로그</h3>
                <div className="filter-pills">
                  {[
                    ['all', '전체'],
                    ['thanks', '💛 고마움'],
                    ['apology', '🍎 사과'],
                    ['upset', '💧 서운함']
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      className={msgFilter === key ? 'active' : ''}
                      onClick={() => setMsgFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="teacher-msg-list">
                {filteredMessages.length === 0 ? (
                  <div className="empty-state">아직 기록된 감정 편지가 없습니다.</div>
                ) : (
                  filteredMessages.map((m) => (
                    <div key={m.id} className={`teacher-msg-item ${m.hiddenByTeacher ? 'is-hidden' : ''}`}>
                      <div className="tm-top">
                        <span className={`type-pill type-${m.type}`}>
                          {EMOTION_TEMPLATES[m.type]?.label || m.type}
                        </span>
                        <strong>
                          {m.fromNumber}번 → {m.toNumber}번
                        </strong>
                        <span className="tm-visibility">
                          {m.isPublic ? '🌳 나무 공개' : '🔒 1:1 비공개'}
                        </span>
                        {m.status === 'reconciled' && (
                          <span className="reconciled-pill">
                            <CheckCircle2 size={13} /> 화해/답장 완료
                          </span>
                        )}
                        <span className="tm-time">{formatTime(m.createdAt)}</span>
                      </div>
                      {m.tag && <div className="mail-tag">#{m.tag}</div>}
                      <p className="tm-body">{m.content}</p>
                      {m.replyText && (
                        <div className="tm-reply">
                          <strong>↳ {m.toNumber}번 답장:</strong> {m.replyText}
                        </div>
                      )}
                      <div className="tm-actions">
                        <button
                          className="ghost-small-btn"
                          onClick={() => handleToggleHide(m.id, m.hiddenByTeacher)}
                        >
                          {m.hiddenByTeacher ? (
                            <>
                              <Eye size={14} /> 숨김 해제
                            </>
                          ) : (
                            <>
                              <EyeOff size={14} /> 학생 화면에서 숨기기
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="panel-card">
              <div className="panel-head">
                <h3>🗨️ 광장 실시간 말풍선 대화 ({data?.chatLogs?.length || 0})</h3>
              </div>
              <div className="teacher-chat-list">
                {(data?.chatLogs || []).length === 0 ? (
                  <div className="empty-state">광장 채팅 기록이 아직 없습니다.</div>
                ) : (
                  data.chatLogs.map((c) => (
                    <div key={c.id} className="teacher-chat-row">
                      <span className="chat-num">{c.studentNumber}번</span>
                      <span className="tc-text">{c.text}</span>
                      <span className="tm-time">{formatTime(c.createdAt)}</span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* 2. 비속어 경고 & 금지어 관리 */}
        {activeTab === 'safety' && (
          <div className="teacher-two-col">
            <section className="panel-card">
              <div className="panel-head">
                <h3>🚨 비속어 차단 & 경고 발생 기록</h3>
              </div>
              <div className="warning-log-list">
                {(data?.warnings || []).length === 0 ? (
                  <div className="empty-state good">
                    ✨ 지금까지 비속어 차단 경고가 0건이에요! 우리 반이 아주 따뜻하게 소통하고 있습니다.
                  </div>
                ) : (
                  data.warnings.map((w) => (
                    <div key={w.id} className="warning-log-card">
                      <div className="wl-top">
                        <span className="warn-student-badge">{w.studentNumber}번 학생</span>
                        <span className="wl-context">
                          {w.context === 'chat' ? '광장 채팅' : w.context === 'reply' ? '화해 답장' : '감정 편지'}
                        </span>
                        <span className="wl-count">누적 {w.warningCountAfter}회</span>
                        {w.autoMuted && <span className="muted-tag">자동 제한됨</span>}
                        <span className="tm-time">{formatTime(w.createdAt)}</span>
                      </div>
                      <div className="wl-text">
                        <strong>차단된 입력:</strong> {w.originalText}
                      </div>
                      <div className="wl-words">
                        감지된 표현:{' '}
                        {w.matchedWords?.map((mw, i) => (
                          <code key={i}>{mw}</code>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="panel-card">
              <div className="panel-head">
                <h3>🛡️ 학급 맞춤 금지어 설정</h3>
              </div>
              <p className="muted-text" style={{ marginBottom: 14 }}>
                기본 한국어 비속어·욕설·따돌림 필터가 자동 작동 중입니다. 우리 반에서만 쓰이는 별명이나 놀림 표현을 추가로 등록할 수 있습니다.
              </p>

              <form onSubmit={handleAddBadWord} className="badword-form">
                <input
                  type="text"
                  value={newWord}
                  onChange={(e) => setNewWord(e.target.value)}
                  placeholder="추가할 금지어 입력 (예: 특정 놀림말)"
                  maxLength={20}
                />
                <button type="submit" className="primary-btn small">
                  <Plus size={16} /> 추가
                </button>
              </form>

              <div className="badword-chips">
                {(data?.customBadWords || []).length === 0 ? (
                  <span className="muted-text">등록된 학급 맞춤 금지어가 없습니다.</span>
                ) : (
                  data.customBadWords.map((w) => (
                    <span key={w} className="badword-chip">
                      {w}
                      <button onClick={() => handleRemoveBadWord(w)} aria-label={`${w} 삭제`}>
                        <X size={13} />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* 3. 학생 번호별 참여 현황 (소외 케어) */}
        {activeTab === 'roster' && (
          <section className="panel-card">
            <div className="panel-head">
              <h3>👥 학생 번호별 소통 현황 (1번 ~ {data?.studentCount}번)</h3>
              <span className="care-legend">
                <AlertCircle size={15} /> 받은 마음이 0개인 학생은 주황색으로 표시되어 소외를 예방할 수 있어요.
              </span>
            </div>

            <div className="roster-table-wrap">
              <table className="roster-table">
                <thead>
                  <tr>
                    <th>번호</th>
                    <th>상태</th>
                    <th>보낸 마음</th>
                    <th>받은 마음</th>
                    <th>사과/행복 포인트</th>
                    <th>경고 횟수</th>
                    <th>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.studentRoster || []).map((st) => (
                    <tr
                      key={st.number}
                      className={`${st.receivedCount === 0 ? 'needs-care' : ''} ${st.muted ? 'is-muted-row' : ''}`}
                    >
                      <td>
                        <strong>{st.number}번</strong>
                      </td>
                      <td>
                        <span className={`presence-pill ${st.online ? 'online' : ''}`}>
                          {st.online ? '🟢 접속 중' : '⚪ 오프라인'}
                        </span>
                      </td>
                      <td>{st.sentCount}건</td>
                      <td>
                        {st.receivedCount}건
                        {st.receivedCount === 0 && <span className="care-badge">관심 필요</span>}
                      </td>
                      <td>
                        🍎 {st.applePoints} · 💛 {st.happinessPoints}
                      </td>
                      <td>
                        <span className={st.warningCount > 0 ? 'warn-num-red' : ''}>
                          {st.warningCount}회
                        </span>
                        {st.muted && <span className="muted-tag">제한 중</span>}
                      </td>
                      <td>
                        <div className="roster-actions">
                          <button
                            className={`ghost-small-btn ${st.muted ? 'unmute' : 'mute'}`}
                            onClick={() => handleToggleMute(st.number, st.muted)}
                          >
                            {st.muted ? (
                              <>
                                <Volume2 size={14} /> 제한 해제
                              </>
                            ) : (
                              <>
                                <VolumeX size={14} /> 채팅 제한
                              </>
                            )}
                          </button>
                          {st.warningCount > 0 && (
                            <button
                              className="ghost-small-btn"
                              onClick={() => handleResetWarnings(st.number)}
                              title="경고 횟수 초기화 및 제한 해제"
                            >
                              <RotateCcw size={14} /> 경고 초기화
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 4. 학급 코드 칠판/프로젝터 공유 화면 */}
        {activeTab === 'share' && (
          <section className="share-projector-card">
            <div className="share-emoji">🌳🍎💛</div>
            <h2>{data?.name} 입장 안내</h2>
            <p>이름을 쓰지 않고 아래 <strong>학급 코드</strong>와 <strong>자신의 번호</strong>만 입력해 입장해요!</p>
            <div className="projector-code">{code}</div>
            <div className="projector-steps">
              <div>
                <span>1</span>
                <p>AppleTree 사이트에 접속하여 <strong>[학생 입장]</strong> 선택</p>
              </div>
              <div>
                <span>2</span>
                <p>학급 코드 <strong>{code}</strong>와 내 <strong>학생 번호(1~{data?.studentCount}번)</strong> 입력</p>
              </div>
              <div>
                <span>3</span>
                <p>귀여운 캐릭터를 골라 친구들에게 고마움과 사과를 나눠요!</p>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
