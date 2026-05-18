import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/contexts/AuthContext";
import Navbar from "@/components/Navbar";
import RouteScrollTop from "@/components/RouteScrollTop";

export const metadata: Metadata = {
  title: "云上影城 - 在线订票系统",
  description: "云上影城在线订票系统，提供最新的电影信息和便捷的在线购票服务",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              // 禁用开发环境的自动刷新
              if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
                // 拦截 WebSocket 连接（HMR）
                const originalWebSocket = window.WebSocket;
                window.WebSocket = function(url, protocols) {
                  if (url && typeof url === 'string' && (url.includes('/_next/webpack-hmr') || url.includes('webpack'))) {
                    console.log('🚫 阻止 HMR WebSocket 连接');
                    return {
                      readyState: 3,
                      close: () => {},
                      send: () => {},
                      addEventListener: () => {},
                      removeEventListener: () => {}
                    };
                  }
                  return new originalWebSocket(url, protocols);
                };
                
                console.log('✅ 页面自动刷新已禁用');
              }
            `,
          }}
        />
      </head>
      <body className="antialiased">
        <AuthProvider>
          <RouteScrollTop />
          <Navbar />
          <main className="min-h-screen bg-gray-50">
            {children}
          </main>
        </AuthProvider>
      </body>
    </html>
  );
}
