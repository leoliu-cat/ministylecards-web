import React, { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useCart } from '../components/CartContext';
import { SEO } from '../components/SEO';

export function TappayResultPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { clearCart } = useCart();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const status = params.get('status');
    const orderId = params.get('order_id');

    if (status === '0') {
      clearCart();
      navigate(orderId ? `/order/success?order_id=${encodeURIComponent(orderId)}` : '/order/success', { replace: true });
    } else {
      navigate('/checkout?payment_error=true', { replace: true });
    }
  }, [location, navigate, clearCart]);

  return (
    <>
      <SEO noIndex title="付款處理中 | MiniStyleCards" description="正在處理您的付款結果。" />
      <div className="pt-32 pb-24 px-4 min-h-[60vh] flex flex-col items-center justify-center">
        <p className="text-gray-500">正在處理付款結果...</p>
      </div>
    </>
  );
}
