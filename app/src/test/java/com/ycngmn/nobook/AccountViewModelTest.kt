package com.ycngmn.nobook

import com.ycngmn.nobook.data.repository.AccountRepository
import com.ycngmn.nobook.ui.viewmodel.AccountViewModel
import io.mockk.coVerify
import io.mockk.mockk
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AccountViewModelTest {

    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    // The WebView is rebuilt in the callback and reads the active account: the write must be done first.
    @Test
    fun switchAccountCallsBackAfterTheDatabaseWrite() {
        val repository = mockk<AccountRepository>(relaxed = true)
        var called = false

        AccountViewModel(repository).switchAccount(7) {
            coVerify { repository.switchAccount(7) }
            called = true
        }

        assertTrue(called)
    }
}
