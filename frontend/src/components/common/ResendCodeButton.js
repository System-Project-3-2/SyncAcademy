// SPDX-License-Identifier: MIT
import React, { useEffect, useState } from 'react';
import { Button } from '@mui/material';
import toast from 'react-hot-toast';

const WAIT_SECONDS = 60; // the server sends at most one code a minute

/**
 * Button that asks for another code, then waits before it can be used again.
 * Pass `waitFirst` when a code was sent just before it appeared.
 */
const ResendCodeButton = ({ onResend, waitFirst = false }) => {
  const [secondsLeft, setSecondsLeft] = useState(waitFirst ? WAIT_SECONDS : 0);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const handleClick = async () => {
    setIsSending(true);
    try {
      const response = await onResend();
      toast.success(response?.message || 'Code sent');
      setSecondsLeft(WAIT_SECONDS);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not send a new code');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Button size="small" onClick={handleClick} disabled={isSending || secondsLeft > 0}>
      {secondsLeft > 0 ? `Resend code in ${secondsLeft}s` : 'Resend code'}
    </Button>
  );
};

export default ResendCodeButton;
