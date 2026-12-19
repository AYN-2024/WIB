package com.aynbeirut.wib;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Insets;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Local scored session. No remote pages, JavaScript bridge, or network permission. */
public final class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    private static final String PAGE="https://"+HOST+"/index.html";
    private WebView view;
    private AudioManager audio;
    private AudioFocusRequest audioRequest;
    private boolean focused, visible, pageReady;
    private int focusSession;

    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        audio=(AudioManager)getSystemService(AUDIO_SERVICE);
        if(Build.VERSION.SDK_INT>=30)getWindow().setDecorFitsSystemWindows(false);
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(252,247,236));
        if(Build.VERSION.SDK_INT>=30)root.setOnApplyWindowInsetsListener((v,insets)->{
            Insets cut=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
            v.setPadding(cut.left,cut.top,cut.right,cut.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(root);
        view=new WebView(this);
        root.addView(view,new FrameLayout.LayoutParams(-1,-1));
        view.setBackgroundColor(Color.rgb(252,247,236));
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setHorizontalScrollBarEnabled(false);
        view.setVerticalScrollBarEnabled(false);
        WebSettings s=view.getSettings();
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setBlockNetworkLoads(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setSupportZoom(false);s.setTextZoom(100);
        // Only the packaged game can load. The OS grants sound separately.
        s.setMediaPlaybackRequiresUserGesture(false);
        view.setWebViewClient(new LocalClient(getApplicationContext(),()->{
            pageReady=true;
            requestAudio();
        }));
        if(Build.VERSION.SDK_INT>=33){
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::goBack);
        }
        view.loadUrl(PAGE);
    }
    private void publishAudioFocus(){
        if(view==null||!pageReady)return;
        view.evaluateJavascript("if(typeof window.setHostAudioFocus==='function')window.setHostAudioFocus("
            +(visible&&focused)+")",null);
    }
    private void requestAudio(){
        // Request once per foreground session. Do not fight other apps for focus.
        if(visible&&pageReady&&audioRequest==null){
            final int session=++focusSession;
            audioRequest=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setWillPauseWhenDucked(true)
                .setAcceptsDelayedFocusGain(true)
                .setOnAudioFocusChangeListener(change->{
                    if(session!=focusSession||!visible)return;
                    focused=change==AudioManager.AUDIOFOCUS_GAIN;
                    publishAudioFocus();
                }).build();
            focused=audio.requestAudioFocus(audioRequest)==AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        }
        publishAudioFocus();
    }
    @Override protected void onPause(){
        visible=false;
        focused=false;
        focusSession++;
        publishAudioFocus();
        if(view!=null){
            view.evaluateJavascript("window.pauseWib && window.pauseWib()",null);
            view.onPause();
        }
        if(audioRequest!=null)audio.abandonAudioFocusRequest(audioRequest);
        audioRequest=null;
        super.onPause();
    }
    @Override protected void onResume(){
        super.onResume();visible=true;
        if(view!=null)view.onResume();
        requestAudio();
    }
    @Override protected void onDestroy(){
        pageReady=false;
        if(view!=null){
            ((FrameLayout)view.getParent()).removeView(view);
            view.stopLoading();view.destroy();view=null;
        }
        super.onDestroy();
    }
    private void goBack(){
        if(view==null){finish();return;}
        view.evaluateJavascript("window.backWib ? window.backWib() : false",
            used->{if(!"true".equals(used)&&!isFinishing())finish();});
    }
    @Override public void onBackPressed(){goBack();}

    static final class LocalClient extends WebViewClient {
        final Context app;
        final Runnable onReady;
        LocalClient(Context context,Runnable ready){app=context;onReady=ready;}
        @Override public void onPageFinished(WebView view,String url){
            if(PAGE.equals(url))onReady.run();
        }
        private WebResourceResponse empty(){
            return new WebResourceResponse("text/plain","UTF-8",404,"Missing",
                Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
        @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
            Uri u=req.getUrl();String path=u.getPath();
            if(!"https".equals(u.getScheme())||!HOST.equals(u.getAuthority())||!"GET".equals(req.getMethod())
                ||path==null||!path.matches("/(?:index\\.html|wib/(?:[a-z0-9_-]+\\.(?:css|js|txt|ttf)|bank/(?:index\\.json|art/[A-Za-z0-9_-]+\\.(?:webp|png|svg))))"))return empty();
            String ext=path.substring(path.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
            String mime;
            switch(ext){
                case "html":mime="text/html";break;
                case "svg":mime="image/svg+xml";break;
                case "ttf":mime="font/ttf";break;
                case "png":mime="image/png";break;
                case "css":mime="text/css";break;
                case "js":mime="application/javascript";break;
                case "json":mime="application/json";break;
                case "jpg":case "jpeg":mime="image/jpeg";break;
                case "webp":mime="image/webp";break;
                case "woff2":mime="font/woff2";break;
                case "txt":mime="text/plain";break;
                default:return empty();
            }
            try {
                InputStream input=app.getAssets().open(path.substring(1));
                String codec=(ext.equals("svg")||ext.equals("js")||ext.equals("json")||mime.startsWith("text/"))?"UTF-8":null;
                Map<String,String> headers=new HashMap<>();
                headers.put("Cache-Control","no-store");
                // Local AssetInputStream exposes the full remaining byte count.
                if(ext.equals("json"))headers.put("Content-Length",String.valueOf(input.available()));
                return new WebResourceResponse(mime,codec,200,"OK",headers,input);
            } catch(IOException e){return empty();}
        }
    }
}
