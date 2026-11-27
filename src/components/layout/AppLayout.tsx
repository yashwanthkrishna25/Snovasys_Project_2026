import React from 'react';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="flex min-h-screen flex-col bg-stone-100 text-moss">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
};

