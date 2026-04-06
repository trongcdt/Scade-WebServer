"use client";

import React, { useState, useEffect } from 'react';
import { createBrowserClient } from '@supabase/auth-helpers-nextjs';
import { ShieldAlert, CheckCircle2, History, AlertTriangle, Clock } from 'lucide-react';
import { AlarmEvent } from '@scada/shared-types';

export default function Alarms() {
  const [activeAlarms, setActiveAlarms] = useState<AlarmEvent[]>([]);
  const [historyAlarms, setHistoryAlarms] = useState<AlarmEvent[]>([]);
  const [loading, setLoading] = useState(true);

  // Initialize supabase browser client
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    const fetchAlarms = async () => {
      setLoading(true);
      const { data: active } = await supabase
        .from('alarm_events')
        .select('*')
        .eq('active', true)
        .order('active_at', { ascending: false });
      
      const { data: history } = await supabase
        .from('alarm_events')
        .select('*')
        .eq('active', false)
        .order('active_at', { ascending: false })
        .limit(20);

      setActiveAlarms(active || []);
      setHistoryAlarms(history || []);
      setLoading(false);
    };

    fetchAlarms();
    
    // Subscribe to real-time alarm changes
    const channel = supabase
      .channel('alarm-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alarm_events' }, payload => {
        console.log('Alarm change received', payload);
        fetchAlarms();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const acknowledgeAlarm = async (alarmId: string) => {
     await supabase
       .from('alarm_events')
       .update({ cleared_at: new Date().toISOString(), active: false })
       .eq('id', alarmId);
  };

  return (
    <main className="min-h-screen p-8 bg-[#0a0a0a]">
      <header className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight">Alarm Center</h1>
        <p className="text-white/40 mt-1">Real-time fault monitoring & event logs</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Active Alarms */}
        <section>
          <div className="flex items-center gap-2 mb-6">
            <ShieldAlert className="w-6 h-6 text-accent-red" />
            <h2 className="text-xl font-bold">Active Alerts ({activeAlarms.length})</h2>
          </div>

          <div className="space-y-4">
            {activeAlarms.length === 0 ? (
               <div className="glass-card p-10 flex flex-col items-center justify-center border-white/5 opacity-50">
                  <CheckCircle2 className="w-12 h-12 text-accent-green mb-4" />
                  <p className="font-medium text-white/50">All Systems Nominal</p>
               </div>
            ) : (
              activeAlarms.map(alarm => (
                <div key={alarm.id} className="glass-card p-5 border-l-4 border-l-accent-red border-white/5 animate-pulse-custom">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${alarm.priority > 1 ? 'bg-accent-red/20 text-accent-red' : 'bg-accent-yellow/20 text-accent-yellow'}`}>
                          {alarm.alarmCode}
                        </span>
                        <span className="text-xs text-white/40">{new Date(alarm.activeAt).toLocaleString()}</span>
                      </div>
                      <p className="font-bold text-lg">{alarm.message}</p>
                      <p className="text-sm text-white/40 mt-1">Source: {alarm.alarmTag}</p>
                    </div>
                    <button 
                      onClick={() => acknowledgeAlarm(alarm.id)}
                      className="px-4 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-sm font-bold transition-all"
                    >
                      Acknowledge
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Alarm History */}
        <section>
          <div className="flex items-center gap-2 mb-6">
            <History className="w-6 h-6 text-primary" />
            <h2 className="text-xl font-bold">Recent History</h2>
          </div>

          <div className="glass-card overflow-hidden border-white/5">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-white/5 text-[10px] font-bold text-white/40 uppercase tracking-widest">
                  <th className="px-6 py-4">Event</th>
                  <th className="px-6 py-4">Triggered</th>
                  <th className="px-6 py-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {historyAlarms.map(event => (
                  <tr key={event.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-semibold">{event.message}</p>
                      <p className="text-xs text-white/20">{event.alarmCode}</p>
                    </td>
                    <td className="px-6 py-4 text-white/60">
                       <div className="flex items-center gap-2">
                         <Clock className="w-3 h-3" />
                         {new Date(event.activeAt).toLocaleTimeString()}
                       </div>
                    </td>
                    <td className="px-6 py-4">
                       <span className="text-accent-green bg-accent-green/10 px-2 py-1 rounded text-[10px] font-bold">CLEARED</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
