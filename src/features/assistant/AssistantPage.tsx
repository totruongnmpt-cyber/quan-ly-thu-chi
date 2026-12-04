import { useMutation, useQuery } from '@tanstack/react-query';
import { Bot, Send, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

interface Answer {
  intent: string;
  question: string;
  answer: string;
  period?: string;
  bullets?: string[];
  link?: { label: string; to: string };
}

export function AssistantPage() {
  const sug = useQuery({ queryKey: ['assistant-suggestions'], queryFn: () => api.get<string[]>('/assistant/suggestions') });
  const [log, setLog] = useState<Answer[]>([]);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const ask = useMutation({ mutationFn: (q: string) => api.post<Answer>('/assistant/ask', { question: q }), onSuccess: (a) => setLog((l) => [...l, a]) });
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [log]);
  const submit = (e?: FormEvent, q = text) => {
    e?.preventDefault();
    if (!q.trim()) return;
    ask.mutate(q.trim());
    setText('');
  };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Trợ lý tài chính" subtitle="Hỏi nhanh về tiền của bạn. Trả lời dựa trên dữ liệu trong ứng dụng." />
      <p className="mb-4 flex items-start gap-2 text-[11px] text-muted">
        <ShieldCheck size={14} className="shrink-0" /> Trợ lý chạy hoàn toàn trên máy của bạn, không gửi dữ liệu ra dịch vụ AI bên ngoài và không tự tạo, sửa hay xóa giao dịch.
      </p>
      <Card className="mb-4 min-h-[300px]">
        {!log.length && (
          <div className="flex flex-col items-center py-6 text-center">
            <span className="mb-3 rounded-full bg-primary/10 p-3 text-primary">
              <Bot size={28} />
            </span>
            <p className="font-serif text-lg">Hôm nay bạn muốn biết gì về ví tiền?</p>
          </div>
        )}
        <div className="space-y-4">
          {log.map((a, i) => (
            <div key={i} className="space-y-2">
              <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-sm text-white">{a.question}</div>
              <div className="max-w-[92%] rounded-2xl rounded-bl-sm bg-latte/50 px-4 py-3 text-sm">
                <p className="font-medium leading-relaxed">{a.answer}</p>
                {a.bullets && a.bullets.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[13px]">
                    {a.bullets.map((b, j) => (
                      <li key={j}>{b}</li>
                    ))}
                  </ul>
                )}
                {a.period && <p className="mt-2 text-[11px] text-muted">Kỳ phân tích: {a.period}</p>}
                {a.link && (
                  <Link to={a.link.to} className="mt-2 inline-block text-xs font-semibold text-primary underline">
                    {a.link.label} →
                  </Link>
                )}
              </div>
            </div>
          ))}
          {ask.isPending && <div className="text-sm text-muted">Đang tính toán...</div>}
        </div>
        <div ref={end} />
      </Card>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {sug.data?.map((s) => (
          <button key={s} className="chip" onClick={() => submit(undefined, s)}>
            {s}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="sticky bottom-24 flex gap-2 lg:bottom-4">
        <input className="input h-12 flex-1 shadow-card" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ví dụ: Tháng này tôi đã chi bao nhiêu?" maxLength={300} />
        <button className="btn-primary h-12 w-12 p-0" disabled={!text.trim() || ask.isPending} aria-label="Gửi">
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}
