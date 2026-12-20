import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import type { ResolvedLocale } from '../i18n.ts';

export interface SafetyConsentModalProps {
  locale?: ResolvedLocale;
  onAccept: (hideForToday: boolean) => void;
}

const SafetyConsentModal: React.FC<SafetyConsentModalProps> = ({
  locale = 'ko',
  onAccept,
}) => {
  const [hideForToday, setHideForToday] = useState<boolean>(false);
  const en = locale === 'en';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn">
      <div className="w-full max-w-md bg-[#161D26] border border-white/[0.1] rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-400/25 text-amber-300 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              {en ? 'Safety Notice & Disclaimer' : '안전 유의 및 면책 안내'}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {en
                ? 'Please review these safety rules before foraging or consuming wild species.'
                : '야생 채취·섭취 전 아래 유의사항을 반드시 확인해 주세요.'}
            </p>
          </div>
        </div>

        <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-3.5 flex flex-col gap-2 text-xs text-slate-300 leading-relaxed">
          {en ? (
            <>
              <p>
                • AI identification and search results are <strong className="text-slate-100">for field reference only</strong> and may vary by camera angle, lighting, or growth stage.
              </p>
              <p>
                • Wild toxic plants and mushrooms can cause severe poisoning. <strong className="text-amber-200">Never harvest or eat without expert cross-verification.</strong>
              </p>
              <p>
                • <strong className="text-slate-100">Final judgment and responsibility</strong> for harvesting, preparation, and consumption rest solely with the user.
              </p>
            </>
          ) : (
            <>
              <p>
                • 본 앱의 <strong className="text-slate-100">식별·검색 결과는 현장 참고용</strong>이며,
                촬영 각도·조명·생육 시기에 따라 오식별될 수 있습니다.
              </p>
              <p>
                • 야생 독초·독버섯 오식 시 중독 위험이 있으므로,{' '}
                <strong className="text-amber-200">전문가의 교차 확인 없이 채취·섭취하지 마십시오.</strong>
              </p>
              <p>
                • 채취·손질·조리·섭취에 대한{' '}
                <strong className="text-slate-100">최종 판단과 책임은 사용자 본인</strong>에게 있습니다.
              </p>
            </>
          )}
        </div>

        <div className="flex flex-col gap-2.5 pt-0.5">
          <label className="flex items-center gap-2.5 cursor-pointer select-none px-1 py-0.5 text-xs text-slate-300 hover:text-slate-100 transition">
            <input
              type="checkbox"
              checked={hideForToday}
              onChange={(e) => setHideForToday(e.target.checked)}
              className="w-4 h-4 rounded accent-[#2F7A60] shrink-0"
            />
            <span>{en ? 'Do not show again today' : '오늘 하루 보지 않기'}</span>
          </label>

          <button
            type="button"
            onClick={() => onAccept(hideForToday)}
            className="w-full py-3 rounded-xl bg-[#2F7A60] hover:bg-[#388D6F] text-white font-semibold text-sm transition active:scale-[0.99]"
          >
            {en ? 'Acknowledge & Continue' : '확인하고 시작하기'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SafetyConsentModal;
