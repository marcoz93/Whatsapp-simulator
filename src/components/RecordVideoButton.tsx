import { useState, useEffect, useRef } from 'react';
import styled from 'styled-components';
import { Video, Square, Loader } from 'lucide-react';
import { useVideoRecorder } from '../hooks/useVideoRecorder';
import { ConversationStep } from '../types';

const RecordButton = styled.button<{ isRecording?: boolean }>`
  position: fixed;
  bottom: 20px;
  left: 80px;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: ${props => props.isRecording ? '#dc2626' : '#7c3aed'};
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.3s ease;
  z-index: 1000;
  padding: 0;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);

  &:hover {
    transform: scale(1.1);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    transform: none;
  }

  svg {
    width: 24px;
    height: 24px;
    color: white;
  }

  @media (max-width: 768px) {
    left: 80px;
    bottom: 20px;
  }
`;

const RecordingIndicator = styled.div`
  position: fixed;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(220, 38, 38, 0.95);
  color: white;
  padding: 12px 24px;
  border-radius: 24px;
  display: flex;
  align-items: center;
  gap: 12px;
  font-weight: 500;
  font-size: 14px;
  z-index: 1001;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  animation: pulse 2s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.8; }
  }
`;

const RecordingDot = styled.div`
  width: 12px;
  height: 12px;
  background: white;
  border-radius: 50%;
  animation: blink 1s ease-in-out infinite;

  @keyframes blink {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }
`;

interface RecordVideoButtonProps {
  phonePreviewRef: React.RefObject<HTMLDivElement>;
  isPlayingConversation: boolean;
  conversationQueue: ConversationStep[];
  currentStepIndex: number;
  onStartPlayback: () => void;
  onStopPlayback: () => void;
}

const RecordVideoButton = ({
  phonePreviewRef,
  isPlayingConversation,
  conversationQueue,
  currentStepIndex,
  onStartPlayback,
  onStopPlayback,
}: RecordVideoButtonProps) => {
  const { isRecording, isPreparing, startRecording, stopRecording, cancelRecording } = useVideoRecorder({
    fps: 30,
    videoBitsPerSecond: 2500000,
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const recordingStartedRef = useRef(false);

  // Start recording
  const handleStartRecording = async () => {
    if (!phonePreviewRef.current) {
      alert('Phone preview element not found');
      return;
    }

    if (conversationQueue.length === 0) {
      alert('No conversation to record. Please create a conversation first.');
      return;
    }

    try {
      recordingStartedRef.current = true;

      // Start the video recording
      await startRecording(phonePreviewRef.current);

      // Wait a bit for recording to stabilize
      await new Promise(resolve => setTimeout(resolve, 500));

      // Start the conversation playback
      onStartPlayback();
    } catch (error) {
      console.error('Error starting recording:', error);
      alert('Failed to start recording. Please try again.');
      recordingStartedRef.current = false;
      cancelRecording();
    }
  };

  // Stop recording
  const handleStopRecording = async () => {
    try {
      setIsProcessing(true);

      // Stop playback
      onStopPlayback();

      // Wait a bit to ensure last frame is captured
      await new Promise(resolve => setTimeout(resolve, 500));

      // Stop recording and get the video blob
      const videoBlob = await stopRecording();

      if (videoBlob) {
        // Create download link
        const url = URL.createObjectURL(videoBlob);
        const a = document.createElement('a');
        a.href = url;

        // Use .webm extension as MediaRecorder typically produces WebM format
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
        a.download = `whatsapp-conversation-${timestamp}.webm`;

        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        // Clean up
        URL.revokeObjectURL(url);
      }

      recordingStartedRef.current = false;
      setIsProcessing(false);
    } catch (error) {
      console.error('Error stopping recording:', error);
      alert('Failed to save recording. Please try again.');
      recordingStartedRef.current = false;
      setIsProcessing(false);
    }
  };

  // Monitor conversation progress and auto-stop when finished
  useEffect(() => {
    if (isRecording && !isPlayingConversation && currentStepIndex >= 0) {
      // Conversation has finished playing
      if (currentStepIndex >= conversationQueue.length - 1) {
        // Wait a bit before stopping to capture the last message fully
        const timer = setTimeout(() => {
          handleStopRecording();
        }, 1500);

        return () => clearTimeout(timer);
      }
    }
  }, [isRecording, isPlayingConversation, currentStepIndex, conversationQueue.length]);

  const handleButtonClick = () => {
    if (isRecording) {
      handleStopRecording();
    } else {
      handleStartRecording();
    }
  };

  const isDisabled = isPreparing || isProcessing;

  return (
    <>
      <RecordButton
        onClick={handleButtonClick}
        isRecording={isRecording}
        disabled={isDisabled}
        title={isRecording ? 'Stop recording' : 'Record conversation as video'}
      >
        {isPreparing || isProcessing ? (
          <Loader className="animate-spin" />
        ) : isRecording ? (
          <Square />
        ) : (
          <Video />
        )}
      </RecordButton>

      {(isRecording || isProcessing) && (
        <RecordingIndicator>
          <RecordingDot />
          {isProcessing ? 'Processing video...' : 'Recording in progress'}
        </RecordingIndicator>
      )}
    </>
  );
};

export default RecordVideoButton;
