import React, { useEffect, useState } from 'react';
import LandingPage from './components/LandingPage.jsx';
import StudentWorld from './components/StudentWorld.jsx';
import TeacherDashboard from './components/TeacherDashboard.jsx';
import TeacherPortal from './components/TeacherPortal.jsx';
import { apiUrl } from './utils/apiBase.js';

const STORAGE_KEY = 'appletree_teacher_session_v1';

export default function App() {
  const [studentSession, setStudentSession] = useState(null);
  const [teacherAccount, setTeacherAccount] = useState(null); // { token, teacher, classes }
  const [teacherSession, setTeacherSession] = useState(null); // { code, teacherPin, teacherToken, initialData }

  // 새로고침 시 로그인된 교사 계정 세션 자동 복원
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!parsed?.token) return;
      fetch(apiUrl('/api/teacher/my-classes'), {
        headers: { 'x-teacher-token': parsed.token }
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.teacher) {
            setTeacherAccount({
              token: parsed.token,
              teacher: data.teacher,
              classes: data.classes || []
            });
          } else {
            localStorage.removeItem(STORAGE_KEY);
          }
        })
        .catch(() => {});
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleTeacherAccountLogin = ({ token, teacher, classes }) => {
    setTeacherAccount({ token, teacher, classes: classes || [] });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token }));
    } catch {
      // ignore
    }
  };

  const handleTeacherLogout = () => {
    setTeacherAccount(null);
    setTeacherSession(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleBackToPortal = async () => {
    setTeacherSession(null);
    if (teacherAccount?.token) {
      try {
        const res = await fetch(apiUrl('/api/teacher/my-classes'), {
          headers: { 'x-teacher-token': teacherAccount.token }
        });
        if (res.ok) {
          const data = await res.json();
          setTeacherAccount((prev) =>
            prev ? { ...prev, teacher: data.teacher, classes: data.classes || [] } : prev
          );
        }
      } catch {
        // ignore
      }
    }
  };

  if (studentSession) {
    return <StudentWorld session={studentSession} onExit={() => setStudentSession(null)} />;
  }

  if (teacherSession) {
    return (
      <TeacherDashboard
        session={teacherSession}
        hasPortal={Boolean(teacherAccount)}
        onBackToPortal={handleBackToPortal}
        onExit={() => setTeacherSession(null)}
      />
    );
  }

  if (teacherAccount) {
    return (
      <TeacherPortal
        account={teacherAccount}
        initialClasses={teacherAccount.classes}
        onOpenDashboard={(sess) => setTeacherSession(sess)}
        onLogout={handleTeacherLogout}
      />
    );
  }

  return (
    <LandingPage
      onStudentJoined={(session) => setStudentSession(session)}
      onTeacherLoggedIn={(session) => setTeacherSession(session)}
      onTeacherAccountAuthenticated={handleTeacherAccountLogin}
    />
  );
}
