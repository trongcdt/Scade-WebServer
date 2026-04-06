"use client";

import React, { useState, useEffect } from 'react';
import { createBrowserClient } from '@supabase/auth-helpers-nextjs';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { Activity, Clock, SlidersHorizontal, ArrowDownZa, Filter } from 'lucide-react';

const COLORS = ['#0066cc', '#4ade80', '#f87171', '#facc15'];

export default function Trends() {
  const [data, setData] = useState<any[]>([]);
  const [selectedTag, setSelectedTag] = useState<string>('boiler.temperature');
  const [range, setRange] = useState<string>('1h');
  
  // Initialize supabase browser client
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    const fetchHistory = async () => {
      const { data: history } = await supabase
        .from('tag_history')
        .select('*')
        .eq('tag_name', selectedTag)
        .order('ts', { ascending: true })
        .limit(100);
      
      if (history) {
        setData(history.map(h => ({
          time: new Date(h.ts).toLocaleTimeString(),
          value: h.value_num,
        })));
      }
    };

    fetchHistory();
    const interval = setInterval(fetchHistory, 10000);
    return () => clearInterval(interval);
  }, [selectedTag, range]);

  return (
    <main className="min-h-screen p-8 bg-[#0a0a0a]">
      <header className="flex justify-between items-center mb-10">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Process Trends</h1>
          <p className="text-white/40 mt-1">Historical analytics and performance analysis</p>
        </div>
        <div className="flex gap-3">
          <div className="flex bg-white/5 border border-white/10 rounded-xl p-1 gap-1">
             {['1h', '6h', '24h', '7d'].map(r => (
               <button 
                 key={r}
                 onClick={() => setRange(r)}
                 className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${range === r ? 'bg-primary text-white' : 'hover:bg-white/5 text-white/40'}`}
               >
                 {r.toUpperCase()}
               </button>
             ))}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Navigation / Side Control */}
        <aside className="lg:col-span-1 glass-card p-6 border-white/5 h-fit">
           <div className="flex items-center gap-2 mb-6">
              <Filter className="w-5 h-5 text-primary" />
              <h2 className="font-bold">Available Data</h2>
           </div>
           <div className="space-y-2">
              {['boiler.temperature', 'boiler.pressure', 'boiler.status'].map(tag => (
                <button
                  key={tag}
                  onClick={() => setSelectedTag(tag)}
                  className={`w-full flex items-center justify-between p-4 rounded-xl border transition-all text-sm font-semibold
                    ${selectedTag === tag ? 'bg-primary/20 border-primary/40 text-primary' : 'bg-white/5 border-white/5 text-white/40 hover:bg-white/10 hover:border-white/10'}`}
                >
                  {tag}
                  {selectedTag === tag && <ArrowDownZa className="w-4 h-4" />}
                </button>
              ))}
           </div>
        </aside>

        {/* Main Chart Area */}
        <div className="lg:col-span-3 glass-card p-8 min-h-[550px] flex flex-col border-white/5">
           <div className="flex items-center justify-between mb-10">
             <div className="flex items-center gap-3">
               <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center">
                 <Activity className="w-6 h-6 text-primary" />
               </div>
               <div>
                  <h2 className="text-xl font-bold">{selectedTag}</h2>
                  <p className="text-xs text-white/40 uppercase font-bold tracking-widest flex items-center gap-1 mt-1">
                    <Clock className="w-3 h-3 text-accent-green" /> Live performance monitoring
                  </p>
               </div>
             </div>
             <div className="text-right">
                <p className="text-xs text-white/40 font-bold uppercase tracking-widest mb-1">Current Value</p>
                <p className="text-3xl font-bold font-mono tracking-tight text-accent-green">
                  {data.length > 0 ? data[data.length-1].value?.toFixed(2) : '--'}
                </p>
             </div>
           </div>

           <div className="flex-grow min-h-[350px]">
             <ResponsiveContainer width="100%" height="100%">
               <AreaChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                 <defs>
                   <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                     <stop offset="5%" stopColor="#0066cc" stopOpacity={0.3}/>
                     <stop offset="95%" stopColor="#0066cc" stopOpacity={0}/>
                   </linearGradient>
                 </defs>
                 <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                 <XAxis 
                    dataKey="time" 
                    stroke="#ffffff40" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false}
                    minTickGap={30}
                 />
                 <YAxis 
                    stroke="#ffffff40" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false} 
                    tickFormatter={(val) => `${val}`}
                 />
                 <Tooltip 
                   contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #333', borderRadius: '12px' }}
                   itemStyle={{ color: '#0066cc', fontWeight: 'bold' }}
                 />
                 <Area 
                    type="monotone" 
                    dataKey="value" 
                    stroke="#0066cc" 
                    strokeWidth={3}
                    fillOpacity={1} 
                    fill="url(#colorValue)" 
                    animationDuration={1500}
                 />
               </AreaChart>
             </ResponsiveContainer>
           </div>
        </div>
      </div>
    </main>
  );
}
