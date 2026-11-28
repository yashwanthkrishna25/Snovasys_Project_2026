import React from 'react';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-hidden bg-stone-100 text-moss transition-colors duration-300 dark:bg-[#0F1410] dark:text-stone-100">
      <Navbar />
      <main className="flex-1 min-w-0 pb-16 sm:pb-0">{children}</main>
      <Footer />
    </div>
  );
};
