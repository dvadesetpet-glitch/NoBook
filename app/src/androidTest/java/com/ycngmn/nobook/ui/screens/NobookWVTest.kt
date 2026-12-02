package com.ycngmn.nobook.ui.screens

import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.ycngmn.nobook.MainActivity
import org.junit.Assert.assertNotSame
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NobookWVTest {

    @get:Rule
    val composeTestRule = createAndroidComposeRule<MainActivity>()

    private fun View.findWebView(): WebView? = when (this) {
        is WebView -> this
        is ViewGroup -> (0 until childCount).firstNotNullOfOrNull { getChildAt(it).findWebView() }
        else -> null
    }

    private fun webView(): WebView? {
        val activity = composeTestRule.activity
        return composeTestRule.runOnUiThread { activity.window.decorView.findWebView() }
    }

    private fun awaitFacebook(): WebView {
        composeTestRule.waitUntil(30_000) {
            val view = webView() ?: return@waitUntil false
            composeTestRule.runOnUiThread { view.url.orEmpty().contains("facebook.com") }
        }
        return webView()!!
    }

    @Test
    fun loadsFacebookInAWebView() {
        awaitFacebook()
    }

    // Switching accounts recreates the Activity; this used to crash with "WebView is not initialized".
    @Test
    fun survivesActivityRecreation() {
        val before = awaitFacebook()

        composeTestRule.activityRule.scenario.recreate()

        assertNotSame(before, awaitFacebook())
    }
}
