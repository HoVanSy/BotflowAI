import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isRegister) {
        await register(fullName, email, password);
      } else {
        await login(email, password);
      }
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Đăng nhập thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (registerMode: boolean) => {
    setIsRegister(registerMode);
    setError('');
  };

  return (
    <main
      className="min-h-screen w-full bg-[#f8f9ff] text-[#0b1c30] antialiased flex items-center justify-center p-4 md:p-8"
      style={{
        backgroundImage: 'radial-gradient(rgba(195, 198, 215, 0.55) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
      }}
    >
      <div className="flex flex-col w-full items-center justify-center">
        <div className="w-full max-w-md bg-white rounded-xl shadow-xl p-4 sm:p-8">
          {/* Header & Logo căn giữa */}
          <div className="flex flex-col items-center text-center mb-5">
            <div className="flex items-center gap-2 mb-4">
              <div
                className="w-9 h-9 rounded-lg bg-[#2563eb] text-white flex items-center justify-center shadow-sm"
                aria-hidden="true"
              >
                <Bot className="w-5 h-5" />
              </div>
              <span className="text-[20px] leading-[28px] font-bold text-[#0b1c30] tracking-tight">
                BotFlow AI
              </span>
            </div>
            <h1 className="text-[24px] leading-[32px] font-bold tracking-[-0.01em] text-[#0b1c30] mb-1">
              {isRegister ? 'Tạo tài khoản mới' : 'Chào mừng trở lại'}
            </h1>
            <p className="text-[14px] leading-[22px] text-[#434655]">
              {isRegister
                ? 'Đăng ký để bắt đầu xây dựng luồng AI của bạn'
                : 'Đăng nhập để tiếp tục xây dựng luồng AI của bạn'}
            </p>
          </div>

          {/* Tab chuyển đổi Đăng nhập / Đăng ký */}
          <div
            aria-label="Chế độ xác thực"
            role="tablist"
            className="bg-[#eff4ff] p-1 rounded-xl grid grid-cols-2 gap-1 mb-5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              onClick={() => switchMode(false)}
              className={`py-2 px-3 rounded-lg text-[12px] leading-[16px] font-semibold transition-all duration-150 cursor-pointer ${
                !isRegister
                  ? 'bg-white text-[#2563eb] shadow-sm'
                  : 'text-[#434655] hover:text-[#0b1c30]'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              onClick={() => switchMode(true)}
              className={`py-2 px-3 rounded-lg text-[12px] leading-[16px] font-semibold transition-all duration-150 cursor-pointer ${
                isRegister
                  ? 'bg-white text-[#2563eb] shadow-sm'
                  : 'text-[#434655] hover:text-[#0b1c30]'
              }`}
            >
              Đăng ký
            </button>
          </div>

          {/* Thông báo lỗi (giữ nguyên logic hiển thị error của code 2) */}
          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-[#ffdad6] text-[13px] text-[#93000a] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Form chính */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {isRegister && (
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="login-fullname"
                  className="text-[12px] leading-[16px] font-semibold text-[#0b1c30]"
                >
                  Họ và tên <span className="text-[#ba1a1a]" aria-hidden="true">*</span>
                </label>
                <input
                  id="login-fullname"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="w-full bg-[#eff4ff] text-[#0b1c30] placeholder:text-[#737686] rounded-lg px-3 py-2 text-[14px] leading-[22px] focus:outline-none focus:bg-[#e5eeff] transition-colors duration-150"
                />
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label
                htmlFor="login-email"
                className="text-[12px] leading-[16px] font-semibold text-[#0b1c30]"
              >
                Email công việc <span className="text-[#ba1a1a]" aria-hidden="true">*</span>
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full bg-[#eff4ff] text-[#0b1c30] placeholder:text-[#737686] rounded-lg px-3 py-2 text-[14px] leading-[22px] focus:outline-none focus:bg-[#e5eeff] transition-colors duration-150"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="text-[12px] leading-[16px] font-semibold text-[#0b1c30]"
                >
                  Mật khẩu <span className="text-[#ba1a1a]" aria-hidden="true">*</span>
                </label>
                {!isRegister && (
                  <a
                    href="#"
                    onClick={(e) => e.preventDefault()}
                    className="text-[12px] leading-[16px] font-semibold text-[#2563eb] hover:text-[#004ac6] transition-colors"
                  >
                    Quên mật khẩu?
                  </a>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#eff4ff] text-[#0b1c30] placeholder:text-[#737686] rounded-lg pl-3 pr-10 py-2 text-[14px] leading-[22px] focus:outline-none focus:bg-[#e5eeff] transition-colors duration-150"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Hiển thị hoặc ẩn mật khẩu"
                  className="absolute right-2 p-1.5 rounded-lg text-[#434655] hover:text-[#0b1c30] hover:bg-[#e5eeff] transition-colors flex items-center justify-center cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-[18px] h-[18px]" />
                  ) : (
                    <Eye className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#2563eb] hover:bg-[#004ac6] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[12px] leading-[16px] font-semibold py-2.5 px-4 rounded-lg shadow-sm transition-all duration-150 flex items-center justify-center gap-2 mt-1 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>
                {submitting
                  ? 'Đang xử lý...'
                  : isRegister
                  ? 'Đăng ký & Tạo Workspace'
                  : 'Đăng nhập'}
              </span>
            </button>
          </form>

          {/* Divider Hoặc tiếp tục với */}
          <div className="flex items-center gap-3 my-5">
            <div className="h-px flex-1 bg-[#dce9ff]" />
            <span className="text-[11px] leading-[16px] tracking-[0.05em] font-semibold text-[#737686] uppercase">
              Hoặc tiếp tục với
            </span>
            <div className="h-px flex-1 bg-[#dce9ff]" />
          </div>

          {/* Nút Social Login (UI theo mẫu 1) */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#eff4ff] hover:bg-[#e5eeff] text-[#0b1c30] text-[12px] leading-[16px] font-semibold transition-colors duration-150 cursor-pointer"
            >
              <svg aria-hidden="true" className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  fill="#4285F4"
                />
                <path
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  fill="#34A853"
                />
                <path
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  fill="#EA4335"
                />
              </svg>
              <span>Google</span>
            </button>
            <button
              type="button"
              className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#eff4ff] hover:bg-[#e5eeff] text-[#0b1c30] text-[12px] leading-[16px] font-semibold transition-colors duration-150 cursor-pointer"
            >
              <svg aria-hidden="true" className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24">
                <path
                  clipRule="evenodd"
                  d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
                  fillRule="evenodd"
                />
              </svg>
              <span>GitHub</span>
            </button>
          </div>

          {/* Footer chuyển đổi chế độ */}
          <p className="text-center text-[14px] leading-[22px] text-[#434655] mt-5">
            {isRegister ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}
            <button
              type="button"
              onClick={() => switchMode(!isRegister)}
              className="text-[12px] leading-[16px] font-semibold text-[#2563eb] hover:text-[#004ac6] ml-1 transition-colors cursor-pointer"
            >
              {isRegister ? 'Đăng nhập' : 'Đăng ký ngay'}
            </button>
          </p>
        </div>
      </div>
    </main>
  );
}