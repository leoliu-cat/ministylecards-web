import React from 'react';
import Markdown from 'react-markdown';
import { SEO } from '../components/SEO';

const termsMarkdown = `
# Terms of Service

## 商品販售政策

**訂單成立:** 
使用者須透過網站訂購產品與服務，取得訂購單與有效訂購單號，支付全額款項後透過內文資料表或Email通知MiniStyleCards，經MiniStyleCards確認成功收款後訂單方得成立。訂單成立前MiniStyleCards無義務提醒使用者。

訂購單有效期限為14天，有效期限內未完成全額付款的訂購單將失效或由網站系統自動刪除。訂購數量須由使用者負責，出貨後若訂購量不足可追加訂購。

訂購單送出後若需修改訂單，需重新訂購並取消原訂單。若已經付款請重新下單後主動與我們聯繫取消原訂單，依據修改幅度可能會有額外費用，多退少補。

**校稿:** 
訂購單若有校稿需求，MiniStyleCards將以Email寄送初稿與使用者校稿，若需進一步修改稿件，使用者須以Email回覆修改要求。

**確稿:** 
稿件經使用者回覆確稿字眼如: 確稿、ok、可送印等方為確稿，即無法再行變更。使用者有全部責任於確稿前校正稿件所有內容，MiniStyleCards無義務提醒稿件內容任何資料錯誤、錯字或問題。

**出貨:** 
出貨方式為 
(1) 使用者前往MiniStyleCards實體商店位址自行取件，或 
(2) 以貨運寄送。若採自行取件，MiniStyleCards將購過電話或Email於商品妥善後通知取件；若採快遞寄送，Mini將於出貨後提供快遞追蹤號碼。通知使用者取件，或貨運收取包裹後即為出貨。

---

## 製成不可抗變因素

MiniStyleCards 目前主要材質有300um象牙卡 / 420um頂級象牙卡 / 500um手工細紋紙對錶超厚卡 / 凸版印刷520um啤酒卡 / 由使用者自行決定與負責印刷材質，MiniStyleCards無義務額外提醒各紙材差異。

紙類製品因溫度、濕度影響、四色印刷色差範圍等問題視為品質正常，無法因此退貨、退費或重印。

螢幕顯示顏色無法作為色彩準確度判斷基準，不接受使用者因螢幕顯示顏色與成品顏色差異而要求的退費、退貨、重新製作。

*   **印刷色差:** 同批次印製或不同批次印製成品，印刷各分色(CMYK)10%以內的色差
*   **紙材誤差:** 卡片、信封紙材厚度、重量+/-10%以內的誤差
*   **燙金壓痕:** 燙金製程壓迫紙張產生的正面壓痕、背面凸痕
*   **燙金誤差:** 燙金位置2mm-3mm(含)以內的位置誤差
*   **印刷髒汙:** 直徑1mm(含)以內汙點包含但不限白點、黑點、圓圈
*   **裁切誤差:** 卡片裁切2mm-3mm(含)以內的誤差

---

## 退貨與退費政策

1.  訂單成立並支付貨款後不接受取消訂單或退費
2.  不接受因製成不可抗變因素所列項目要求退費、退貨、重製等要求
3.  因下單後3個工作天內需要填妥新人資訊表單, 因此延遲不接受退費、退貨等要求
4.  不接受與想像不符等說法要求退費、退貨、重製等要求
5.  成品因運輸途中發生的損壞、遺失、淋雨、明顯不可復原折痕等可接受重置要求
6.  成品與確稿內容不ㄧ致, Mini無條件重置商品。
7.  成品品質超出製成不可抗變因素合理範圍,接受退費、退貨、重製等要求
8.  收到訂購商品後詳細檢查, 如有問題請於七天內來訊 03-4687530 / info@ministylecards.com 反應

---

## 線上刷卡條款政策

1.  線上金流使用Tappay系統 / 合作銀行：中國信託銀行
2.  中國信託銀行保留發卡及交易核准與否之權利, 凡交易一經核准, 本人應遵守相關規定且依約按月繳納信卡卡帳單之款項
3.  持卡人如有停卡、違約或債信貶落等情事,即喪失付款之權力,持卡人應一次付清剩餘所有產品款項
4.  本人應於收到訂購商品後詳細檢查, 如有問題請於七天內來訊 03-4687530 / info@ministylecards.com 反應
5.  中國信託商業銀行僅提供信用卡金流服務, 於本商舖購買商品之品質、售後服務等相關問題係由樂卡科技公司提供服務
6.  本人對於服務品質與商品之爭議或退費問題, 與中國信託銀行無涉, 不得以此拒繳中國信託信用卡款項之理由。
7.  本人對於服務品質與商品之爭議或退費問題, 均遵守本服務條款之退貨與退費政策項目
8.  到期未收到帳單時, 本人應主動向中國信託銀行索取帳單, 不以此為拒繳理由

---

## 商標與著作權

本網站由「樂卡科技」（以下簡稱 MiniStyleCards）所經營。本網站所刊載之內容，包括但不限於文字報導、照片、影像、插圖、影音檔案、網站畫面編排、網頁設計等素材，均受中華民國著作權法、國際著作權法律及智慧財產權等相關法律保障，其所享有之智慧財產權利包括但不限於商標權、專利權、著作權、營業秘密與專有技術等,未經MiniStyleCards授權不得複製。

---

## 作品展示權力

透過 Ministylecards 購買的所有商品設計，我們保留分享和展示的權利。

如果您希望保留設計的隱私，請提前告知，我們將尊重您的需求並不公開分享。

**我已經詳細閱讀這個頁面，並同意這樣的合作方式。**

---

### 聯絡我們

*   **公司名稱：**樂卡科技有限公司
*   **品牌名：**MiniStyleCards
*   **電話：**(03) 468-7530
*   **Mail:** info@ministylecards.com
`;

export function TermsPage() {
  return (
    <>
      <SEO
        title="服務條款 Terms of Service | MiniStyleCards"
        description="MiniStyleCards 商品販售政策、設計校稿、印刷確稿與出貨配送服務條款說明。"
        url="https://www.ministylecards.com/terms"
        canonicalUrl="https://www.ministylecards.com/terms"
      />
      <div className="pt-32 pb-24 px-4 md:px-12 max-w-4xl mx-auto">
        <div className="mb-12">
          <h1 className="text-3xl font-medium tracking-wider mb-2">服務條款</h1>
          <p className="text-gray-500 font-serif italic">Terms of Service</p>
        </div>

        <div className="prose prose-sm md:prose-base prose-headings:font-normal prose-headings:tracking-widest prose-h1:hidden prose-h2:text-xl prose-h2:mt-12 prose-h2:mb-6 prose-h2:pb-3 prose-h2:border-b prose-h2:border-gray-200 prose-p:text-gray-600 prose-p:leading-relaxed prose-li:text-gray-600 prose-strong:font-medium prose-strong:text-gray-900 max-w-none">
          <Markdown>{termsMarkdown}</Markdown>
        </div>
      </div>
    </>
  );
}
